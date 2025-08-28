import { LightNode, createLightNode } from "@waku/sdk";
import { generateKeyPairFromSeed } from "@libp2p/crypto/keys";
import { fromString } from "uint8arrays";
import { sha256, generateRandomNumber } from "./utils";

export const DEFAULT_CONTENT_TOPIC = "/js-waku-examples/1/message-ratio/utf8"; // Testing store functionality
// export const DEFAULT_CONTENT_TOPIC = "/js-waku-examples/1/message-ratio/utf8";
// export const DEFAULT_CONTENT_TOPIC = "/mband0/1/offers/proto";

let wakuNodeInstance: LightNode | null = null;

export async function getWakuNode(): Promise<LightNode> {
    if (wakuNodeInstance) {
        return wakuNodeInstance;
    }

    let seed = localStorage.getItem("seed");
    if (!seed) {
        seed = (await sha256(generateRandomNumber())).slice(0, 32);
        localStorage.setItem("seed", seed);
    }

    const privateKey = await generateKeyPairFromSeed("Ed25519", fromString(seed));

    const node = await createLightNode({
        defaultBootstrap: true,
        discovery: {
            dns: true,
            peerExchange: true,
            peerCache: true,
        },
        numPeersToUse: 2,
        libp2p: {
            privateKey,
        },
    });

    (window as any).waku = node;

    await node.start();
    await node.waitForPeers();

    wakuNodeInstance = node;
    return node;
}

export function getPeerId(): string | undefined {
    return wakuNodeInstance?.libp2p.peerId.toString();
}

export function createWakuEncoder() {
    return wakuNodeInstance!.createEncoder({
        contentTopic: DEFAULT_CONTENT_TOPIC,
    });
}

export function createWakuDecoder() {
    return wakuNodeInstance!.createDecoder({
        contentTopic: DEFAULT_CONTENT_TOPIC,
    });
}

export interface PeerInfo {
    peer_id: string;
    protocols: string[];
    addresses: string[];
    connection_status: string;
}

export async function getConnectedPeers(): Promise<PeerInfo[]> {
    if (!wakuNodeInstance) return [];
    
    const connections = wakuNodeInstance.libp2p.getConnections();
    const peer_infos: PeerInfo[] = [];
    
    for (const connection of connections) {
        const peer_id = connection.remotePeer.toString();
        const protocols = Array.from(connection.streams.map(s => s.protocol || 'unknown'));
        const addresses = connection.remoteAddr ? [connection.remoteAddr.toString()] : [];
        
        // Get additional protocol info from identify service if available
        let additional_protocols: string[] = [];
        try {
            const identify_service = wakuNodeInstance.libp2p.services?.identify;
            if (identify_service) {
                // Try to get peer info from identify service
                const peer_store = wakuNodeInstance.libp2p.peerStore;
                const peer = await peer_store.get(connection.remotePeer);
                additional_protocols = Array.from(peer.protocols || []);
            }
        } catch (error) {
            // Ignore identify errors
        }
        
        const combined_protocols = protocols.concat(additional_protocols);
        const unique_protocols = Array.from(new Set(combined_protocols));
        const all_protocols = unique_protocols.filter(p => p !== 'unknown');
        
        peer_infos.push({
            peer_id,
            protocols: all_protocols,
            addresses,
            connection_status: connection.status
        });
    }
    
    return peer_infos;
}

export function getConnectionCount(): number {
    if (!wakuNodeInstance) return 0;
    return wakuNodeInstance.libp2p.getConnections().length;
}
