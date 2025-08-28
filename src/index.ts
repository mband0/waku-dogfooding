import {
  getWakuNode,
  createWakuEncoder,
  createWakuDecoder,
  getPeerId,
  getConnectedPeers,
  getConnectionCount,
  DEFAULT_CONTENT_TOPIC
} from "./waku-service";
import { DecodedMessage } from "@waku/sdk";
import {
  encodeMessage,
  decodeMessage,
  ChatMessage,
  ProtoChatMessage,
} from "./message-service";
import {
  updatePeerIdDisplay,
  incrementSentByMe,
  incrementReceivedMine,
  incrementReceivedOthers,
  incrementFailedToSend,
  addMessageToLog,
  renderMessages,
  getSearchTerm,
  updateConnectionCount,
  updatePeerList,
  updateHistoricalLoadingStatus,
  updateTopicDisplay,
} from "./ui-manager";

const NUM_MESSAGES_PER_BATCH = 1;
let batchCounter = 0;
let continuousSendingIntervalId: number | null = null;
let isContinuousSending = false;

async function initializeApp() {
  try {
    console.log("Initializing Waku node...");
    const node = await getWakuNode();
    const currentPeerId = getPeerId();
    console.log("Waku node initialized. Peer ID:", currentPeerId);

    if (currentPeerId) {
      updatePeerIdDisplay(currentPeerId);
    }
    
    updateTopicDisplay(DEFAULT_CONTENT_TOPIC);

    const sendMessageBatch = async () => {
      const encoder = createWakuEncoder();
      const messageInputEl = document.getElementById("messageInput") as HTMLInputElement;
      const customMessage = messageInputEl?.value || "";
      batchCounter++;
      console.log(`Sending message ${batchCounter}...`);
      for (let i = 0; i < NUM_MESSAGES_PER_BATCH; i++) {
        const baseMessage = customMessage || `Message ${batchCounter}`;
        const messageContent = `${baseMessage} @ ${new Date().toLocaleTimeString()}`;
        const payload = encodeMessage(messageContent);

        const tempDecodedMessage = ProtoChatMessage.decode(payload);
        const messageId = (tempDecodedMessage as any).id || `temp-id-${Date.now()}`;

        const chatMessage: ChatMessage = {
          id: messageId,
          timestamp: Date.now(),
          senderPeerId: currentPeerId || "unknown",
          content: messageContent
        };

        try {
          const result = await node.lightPush.send(encoder, {
            payload,
            timestamp: new Date(chatMessage.timestamp),
          }, { autoRetry: true });

          if (result.successes.length > 0) {
            console.log(`Message (ID: ${chatMessage.id}) sent successfully.`);
            incrementSentByMe();
            addMessageToLog(chatMessage, 'sent');
          } else {
            console.warn(`Failed to send message (ID: ${chatMessage.id}):`, result.failures);
            const failureReason = result.failures.length > 0 
              ? String(result.failures[0].error) || 'Unknown error'
              : 'No peers available';
            const failedPeer = result.failures.length > 0 
              ? result.failures[0].peerId?.toString()
              : undefined;
            
            const failedMessage: ChatMessage = {
              ...chatMessage,
              failureInfo: {
                error: failureReason,
                peer: failedPeer
              }
            };
            incrementFailedToSend();
            addMessageToLog(failedMessage, 'failed');
          }
        } catch (error) {
          console.error(`Error sending message (ID: ${chatMessage.id}):`, error);
          const failedMessage: ChatMessage = {
            ...chatMessage,
            failureInfo: {
              error: String(error) || 'Unknown error'
            }
          };
          incrementFailedToSend();
          addMessageToLog(failedMessage, 'failed');
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      console.log("Message sending complete.");
    };

    const startContinuousSending = async () => {
      if (isContinuousSending) return;
      isContinuousSending = true;
      const toggleButton = document.getElementById("toggleContinuousSendButton");
      if (toggleButton) toggleButton.textContent = "Stop Continuous Sending";
      if (toggleButton) toggleButton.classList.replace("btn-success", "btn-danger");

      console.log("Starting continuous message sending...");
      continuousSendingIntervalId = window.setInterval(async () => {
        const encoder = createWakuEncoder();
        const messageInputEl = document.getElementById("messageInput") as HTMLInputElement;
        const customMessage = messageInputEl?.value || "Continuous Send";
        const messageContent = `${customMessage} @ ${new Date().toLocaleTimeString()}`;
        const payload = encodeMessage(messageContent);
        const tempDecodedMessage = ProtoChatMessage.decode(payload);
        const messageId = (tempDecodedMessage as any).id || `temp-id-${Date.now()}`;

        const chatMessage: ChatMessage = {
          id: messageId,
          timestamp: Date.now(),
          senderPeerId: getPeerId() || "unknown",
          content: messageContent
        };

        try {
          const result = await node.lightPush.send(encoder, {
            payload,
            timestamp: new Date(chatMessage.timestamp),
          }, { autoRetry: true });

          if (result.successes.length > 0) {
            console.log(`Continuous message (ID: ${chatMessage.id}) sent successfully.`);
            incrementSentByMe();
            addMessageToLog(chatMessage, 'sent');
          } else {
            console.warn(`Failed to send continuous message (ID: ${chatMessage.id}):`, result.failures);
          }
        } catch (error) {
          console.error(`Error sending continuous message (ID: ${chatMessage.id}):`, error);
        }
      }, 2000); // Send a message every 2 seconds
    };

    const stopContinuousSending = () => {
      if (!isContinuousSending || continuousSendingIntervalId === null) return;
      isContinuousSending = false;
      const toggleButton = document.getElementById("toggleContinuousSendButton");
      if (toggleButton) toggleButton.textContent = "Start Continuous Sending";
      if (toggleButton) toggleButton.classList.replace("btn-danger", "btn-success");

      console.log("Stopping continuous message sending...");
      clearInterval(continuousSendingIntervalId);
      continuousSendingIntervalId = null;
    };

    const subscribeToMessages = async () => {
      const decoder = createWakuDecoder();

      const loadHistoricalMessages = async () => {
        console.log("Loading historical messages from store...");
        updateHistoricalLoadingStatus("Loading historical messages...");
        
        const generator = node.store.queryGenerator([decoder], { 
          timeStart: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7), // Last 7 days
          timeEnd: new Date() 
        });
        
        let historical_count = 0;
        try {
          for await (const messages of generator) {
            const processed_messages = await Promise.all(messages);
            
            for (const waku_message of processed_messages) {
              if (waku_message && waku_message.payload) {
                const chat_message = decodeMessage(waku_message.payload);
                if (chat_message) {
                  historical_count++;
                  console.log(`Historical message ${historical_count}:`, chat_message.id);
                  updateHistoricalLoadingStatus(`Loading historical messages... (${historical_count} found)`);
                  
                  if (chat_message.senderPeerId === currentPeerId) {
                    // Don't double count our own messages that we already tracked when sent
                    addMessageToLog(chat_message, 'received-mine');
                  } else {
                    incrementReceivedOthers();
                    addMessageToLog(chat_message, 'received-other');
                  }
                }
              }
            }
          }
          console.log(`Loaded ${historical_count} historical messages from store`);
          updateHistoricalLoadingStatus(`Historical messages loaded: ${historical_count} Complete`);
        } catch (error) {
          console.error("Error querying store:", error);
          updateHistoricalLoadingStatus("Error loading historical messages");
        }
      };

      (window as any)["storeQuery"] = loadHistoricalMessages;

      console.log("Subscribing to messages...");
      await node.filter.subscribe(decoder, (wakuMessage: DecodedMessage) => { 
        console.log("Raw Waku message received, payload length:", wakuMessage.payload.length);
        const chatMessage = decodeMessage(wakuMessage.payload);

        if (chatMessage) {
          console.log("Decoded chat message:", chatMessage);
          if (chatMessage.senderPeerId === currentPeerId) {
            incrementReceivedMine();
            console.log("Received own message (loopback):", chatMessage.id);
          } else {
            incrementReceivedOthers();
            addMessageToLog(chatMessage, 'received-other');
            console.log("Received message from other peer:", chatMessage.id);
          }
        } else {
          console.warn("Could not decode received Waku message. Payload might be malformed or not a ChatMessage.");
        }
      });
      console.log("Subscription active.");
    };

    const sendMessageButton = document.getElementById("sendMessageButton");
    if (sendMessageButton) {
      sendMessageButton.addEventListener("click", () => {
        console.log("Send Message Button clicked");
        sendMessageBatch();
      });
    }

    const toggleContinuousSendButton = document.getElementById("toggleContinuousSendButton");
    if (toggleContinuousSendButton) {
      toggleContinuousSendButton.addEventListener("click", () => {
        if (isContinuousSending) {
          stopContinuousSending();
        } else {
          startContinuousSending();
        }
      });
    }

    const searchButton = document.getElementById("searchButton");
    if (searchButton) {
      searchButton.addEventListener("click", () => {
        console.log("Search button clicked");
        renderMessages(getSearchTerm());
      });
    }
    
    const searchInput = document.getElementById("searchInput");
    if(searchInput) {
      searchInput.addEventListener("input", () => { 
        console.log("Search input changed");
        renderMessages(getSearchTerm());
      });
    }

    const refreshPeerInfo = async () => {
      try {
        const peers = await getConnectedPeers();
        const connectionCount = getConnectionCount();
        
        updateConnectionCount(connectionCount);
        updatePeerList(peers);
        console.log(`Updated peer info: ${connectionCount} connections, ${peers.length} peers with details`);
      } catch (error) {
        console.error("Error refreshing peer info:", error);
      }
    };

    const refreshPeersButton = document.getElementById("refreshPeersButton");
    if (refreshPeersButton) {
      refreshPeersButton.addEventListener("click", () => {
        console.log("Refresh peers button clicked");
        refreshPeerInfo();
      });
    }

    // Auto-refresh peer info every 10 seconds
    setInterval(refreshPeerInfo, 10000);
    
    // Initial peer info refresh
    setTimeout(refreshPeerInfo, 2000);

    await subscribeToMessages();
    
    // Load historical messages after a short delay to allow connections to establish
    setTimeout(async () => {
      try {
        await (window as any).storeQuery();
      } catch (error) {
        console.error("Failed to load historical messages:", error);
      }
    }, 5000); // Wait 5 seconds after app startup
    
    console.log("Application setup complete. Click 'Send Message' to send messages.");

  } catch (error) {
    console.error("Critical error during app initialization:", error);
    const peerIdDisplayEl = document.getElementById("peerIdDisplay");
    if(peerIdDisplayEl) peerIdDisplayEl.textContent = "Error connecting to Waku Network.";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  console.log("DOM fully loaded and parsed. Starting app initialization.");
  initializeApp();
});
