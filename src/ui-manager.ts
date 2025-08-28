import { ChatMessage } from "./message-service";
import { PeerInfo } from "./waku-service";

const sentByMeCountEl = document.getElementById("sentByMeCount") as HTMLSpanElement;
const receivedMineCountEl = document.getElementById("receivedMineCount") as HTMLSpanElement;
const receivedOthersCountEl = document.getElementById("receivedOthersCount") as HTMLSpanElement;
const peerIdDisplayEl = document.getElementById("peerIdDisplay") as HTMLSpanElement;
const topicDisplayEl = document.getElementById("topicDisplay") as HTMLSpanElement;
const messageListEl = document.getElementById("messageList") as HTMLDivElement;
const searchInputEl = document.getElementById("searchInput") as HTMLInputElement;
const failedToSendCountEl = document.getElementById("failedToSendCount") as HTMLSpanElement;
const connectionCountEl = document.getElementById("connectionCount") as HTMLSpanElement;
const peerListEl = document.getElementById("peerList") as HTMLDivElement;
const historicalLoadingStatusEl = document.getElementById("historicalLoadingStatus") as HTMLSpanElement;

let sentByMe = 0;
let receivedMine = 0;
let receivedOthers = 0;
let failedToSend = 0;

let currentMessages: ChatMessage[] = [];
let currentPeerId: string | undefined;

export function updatePeerIdDisplay(peerId: string) {
    currentPeerId = peerId;
    if (peerIdDisplayEl) {
        peerIdDisplayEl.textContent = peerId;
    }
}

export function updateTopicDisplay(topic: string) {
    if (topicDisplayEl) {
        topicDisplayEl.textContent = topic;
    }
}

export function incrementSentByMe() {
    sentByMe++;
    if (sentByMeCountEl) sentByMeCountEl.textContent = sentByMe.toString();
}

export function incrementReceivedMine() {
    receivedMine++;
    if (receivedMineCountEl) receivedMineCountEl.textContent = receivedMine.toString();
}

export function incrementReceivedOthers() {
    receivedOthers++;
    if (receivedOthersCountEl) receivedOthersCountEl.textContent = receivedOthers.toString();
}

export function incrementFailedToSend() {
    failedToSend++;
    if (failedToSendCountEl) failedToSendCountEl.textContent = failedToSend.toString();
}

export function addMessageToLog(message: ChatMessage, type: 'sent' | 'received-mine' | 'received-other' | 'failed') {
    currentMessages.push(message);
    renderMessages(); 
}

export function renderMessages(filterText?: string) {
    if (!messageListEl) return;

    messageListEl.innerHTML = "";

    const messagesToRender = filterText
        ? currentMessages.filter(msg => {
            const searchTerm = filterText.toLowerCase();
            return (
                msg.content.toLowerCase().includes(searchTerm) ||
                msg.id.toLowerCase().includes(searchTerm) ||
                msg.senderPeerId.toLowerCase().includes(searchTerm)
            );
        })
        : currentMessages;

    messagesToRender.sort((a, b) => a.timestamp - b.timestamp);

    messagesToRender.forEach(message => {
        const item = document.createElement("div");
        item.classList.add("message-item");

        let typeClass = '';
        let senderPrefix = '';

        if (message.failureInfo) {
            typeClass = 'failed';
            senderPrefix = 'Me (Failed)';
            item.style.backgroundColor = '#ffebee';
            item.style.borderLeft = '4px solid #f44336';
        } else if (message.senderPeerId === currentPeerId) {
            typeClass = 'sent';
            senderPrefix = 'Me';
        } else {
            typeClass = 'received-other'; 
            senderPrefix = `Other (${message.senderPeerId.substring(0, 6)}...)`;
        }
        
        item.classList.add(typeClass);

        const idText = document.createElement("p");
        idText.classList.add("message-id");
        idText.textContent = `ID: ${message.id}`;

        const contentP = document.createElement("p");
        contentP.classList.add("content");
        contentP.textContent = message.content;

        const senderInfoP = document.createElement("p");
        senderInfoP.classList.add("sender-info");
        senderInfoP.textContent = `From: ${senderPrefix}`;
        
        const timestampP = document.createElement("p");
        timestampP.classList.add("timestamp");
        timestampP.textContent = new Date(message.timestamp).toLocaleTimeString();

        item.appendChild(idText);
        item.appendChild(senderInfoP);
        item.appendChild(contentP);
        item.appendChild(timestampP);

        // Add failure information if present
        if (message.failureInfo) {
            const failureInfoP = document.createElement("p");
            failureInfoP.classList.add("failure-info");
            failureInfoP.style.color = '#d32f2f';
            failureInfoP.style.fontWeight = 'bold';
            failureInfoP.textContent = `Failed: ${message.failureInfo.error}${message.failureInfo.peer ? ` (Peer: ${message.failureInfo.peer.substring(0, 12)}...)` : ''}`;
            item.appendChild(failureInfoP);
        }

        messageListEl.appendChild(item);
    });
}

export function getSearchTerm(): string {
    return searchInputEl ? searchInputEl.value : "";
}

export function updateConnectionCount(count: number) {
    if (connectionCountEl) {
        connectionCountEl.textContent = count.toString();
    }
}

export function updatePeerList(peers: PeerInfo[]) {
    if (!peerListEl) return;

    peerListEl.innerHTML = "";

    if (peers.length === 0) {
        const noPeersEl = document.createElement("p");
        noPeersEl.classList.add("no-peers");
        noPeersEl.textContent = "No peers connected";
        peerListEl.appendChild(noPeersEl);
        return;
    }

    peers.forEach(peer => {
        const peerEl = document.createElement("div");
        peerEl.classList.add("peer-item");

        const peerIdEl = document.createElement("h4");
        peerIdEl.classList.add("peer-id");
        peerIdEl.textContent = `Peer: ${peer.peer_id.substring(0, 12)}...`;

        const statusEl = document.createElement("p");
        statusEl.classList.add("peer-status");
        statusEl.textContent = `Status: ${peer.connection_status}`;

        const protocolsEl = document.createElement("div");
        protocolsEl.classList.add("peer-protocols");

        const protocolsHeaderEl = document.createElement("h5");
        protocolsHeaderEl.textContent = "Supported Protocols:";
        protocolsEl.appendChild(protocolsHeaderEl);

        if (peer.protocols.length === 0) {
            const noProtocolsEl = document.createElement("p");
            noProtocolsEl.textContent = "No protocols detected";
            noProtocolsEl.style.fontStyle = "italic";
            noProtocolsEl.style.color = "#666";
            protocolsEl.appendChild(noProtocolsEl);
        } else {
            const protocolsListEl = document.createElement("ul");
            peer.protocols.forEach(protocol => {
                const protocolItemEl = document.createElement("li");
                protocolItemEl.textContent = protocol;
                protocolsListEl.appendChild(protocolItemEl);
            });
            protocolsEl.appendChild(protocolsListEl);
        }

        if (peer.addresses.length > 0) {
            const addressesEl = document.createElement("div");
            addressesEl.classList.add("peer-addresses");
            
            const addressHeaderEl = document.createElement("h5");
            addressHeaderEl.textContent = "Addresses:";
            addressesEl.appendChild(addressHeaderEl);

            const addressListEl = document.createElement("ul");
            peer.addresses.forEach(address => {
                const addressItemEl = document.createElement("li");
                addressItemEl.textContent = address;
                addressItemEl.style.fontSize = "0.8em";
                addressItemEl.style.wordBreak = "break-all";
                addressListEl.appendChild(addressItemEl);
            });
            addressesEl.appendChild(addressListEl);
            peerEl.appendChild(addressesEl);
        }

        peerEl.appendChild(peerIdEl);
        peerEl.appendChild(statusEl);
        peerEl.appendChild(protocolsEl);

        peerListEl.appendChild(peerEl);
    });
}

export function updateHistoricalLoadingStatus(message: string) {
    if (historicalLoadingStatusEl) {
        historicalLoadingStatusEl.textContent = message;
        if (message.includes('Complete') || message.includes('Error')) {
            setTimeout(() => {
                if (historicalLoadingStatusEl) {
                    historicalLoadingStatusEl.style.display = 'none';
                }
            }, 3000);
        }
    }
}
