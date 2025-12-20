import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface ReputationData {
  id: string;
  name: string;
  encryptedScore: number;
  publicData1: number;
  publicData2: number;
  description: string;
  creator: string;
  timestamp: number;
  decryptedScore: number;
  isVerified: boolean;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [scores, setScores] = useState<ReputationData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingScore, setCreatingScore] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newScoreData, setNewScoreData] = useState({ name: "", score: "", description: "" });
  const [selectedScore, setSelectedScore] = useState<ReputationData | null>(null);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [userHistory, setUserHistory] = useState<{ action: string; timestamp: number; details: string }[]>([]);
  const [stats, setStats] = useState({ total: 0, verified: 0, average: 0, trend: 0 });

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setScores([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const scoresList: ReputationData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          scoresList.push({
            id: businessId,
            name: businessData.name,
            encryptedScore: 0,
            publicData1: Number(businessData.publicValue1) || 0,
            publicData2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            decryptedScore: Number(businessData.decryptedValue) || 0,
            isVerified: businessData.isVerified
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setScores(scoresList);
      calculateStats(scoresList);
    } catch (e) {
      console.error('Failed to load data:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setScores([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const calculateStats = (data: ReputationData[]) => {
    const total = data.length;
    const verified = data.filter(d => d.isVerified).length;
    const avg = data.length > 0 ? data.reduce((sum, d) => sum + d.publicData1, 0) / data.length : 0;
    const trend = data.length > 1 ? (data[data.length-1].publicData1 - data[0].publicData1) / 10 : 0;
    setStats({ total, verified, average: avg, trend });
  };

  const addToHistory = (action: string, details: string) => {
    setUserHistory(prev => [{
      action,
      timestamp: Date.now(),
      details
    }, ...prev.slice(0, 9)]);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing..." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createScore = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingScore(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating score..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract");
      
      const scoreValue = parseInt(newScoreData.score) || 0;
      const businessId = `score-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, scoreValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newScoreData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        Math.floor(Math.random() * 100),
        Math.floor(Math.random() * 100),
        newScoreData.description || "Ghost Reputation Score"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Score created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      addToHistory("Create Score", `Created ${newScoreData.name}`);
      await loadData();
      setShowCreateModal(false);
      setNewScoreData({ name: "", score: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingScore(false); 
    }
  };

  const decryptScore = async (id: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(id);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(id);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(id, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addToHistory("Decrypt Score", `Decrypted ${id}`);
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract available!" });
        addToHistory("Check Availability", "Contract is available");
      }
    } catch (e) {
      setTransactionStatus({ visible: true, status: "error", message: "Check failed" });
    } finally {
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    }
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Ghost Reputation...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Ghost Reputation</h1>
          <p>KarmaVoid Index</p>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailability} 
            className="check-btn"
          >
            Check Status
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM init..." : ""}
          >
            + New Score
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to enable FHE operations
            </div>
            <button className="banner-close" onClick={() => setShowConnectPrompt(false)}>×</button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Required</h3>
              <p>Connect wallet to:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Initialize FHE</h4>
                    <p>FHEVM auto-initializes</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Create Scores</h4>
                    <p>Encrypt with FHE</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Decrypt Data</h4>
                    <p>Verify on-chain</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <div className="dashboard-grid">
        <div className="dashboard-panel stats-panel">
          <h3>Statistics</h3>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">Total Scores</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.verified}</div>
              <div className="stat-label">Verified</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.average.toFixed(1)}</div>
              <div className="stat-label">Avg Score</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.trend > 0 ? '+' : ''}{stats.trend.toFixed(1)}%</div>
              <div className="stat-label">Trend</div>
            </div>
          </div>
        </div>

        <div className="dashboard-panel chart-panel">
          <h3>Score Distribution</h3>
          <div className="chart-container">
            {scores.length === 0 ? (
              <div className="empty-chart">No data</div>
            ) : (
              <div className="bar-chart">
                {scores.slice(0, 5).map((score, i) => (
                  <div key={i} className="chart-bar">
                    <div 
                      className="bar-fill" 
                      style={{ height: `${Math.min(100, (score.publicData1 / 10) * 100)}%` }}
                    />
                    <div className="bar-label">{score.publicData1}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="dashboard-panel history-panel">
          <h3>User History</h3>
          <div className="history-list">
            {userHistory.length === 0 ? (
              <div className="empty-history">No history</div>
            ) : (
              userHistory.map((item, i) => (
                <div key={i} className="history-item">
                  <div className="history-action">{item.action}</div>
                  <div className="history-time">{new Date(item.timestamp).toLocaleTimeString()}</div>
                  <div className="history-details">{item.details}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="dashboard-panel realtime-panel">
          <h3>Real-time Data</h3>
          <div className="realtime-grid">
            <div className="realtime-item">
              <div className="realtime-value">{scores.length}</div>
              <div className="realtime-label">Scores</div>
              <div className="realtime-trend">Live</div>
            </div>
            <div className="realtime-item">
              <div className="realtime-value">{scores.filter(s => s.isVerified).length}</div>
              <div className="realtime-label">Verified</div>
              <div className="realtime-trend">Updated</div>
            </div>
            <div className="realtime-item">
              <div className="realtime-value">{isConnected ? 'Online' : 'Offline'}</div>
              <div className="realtime-label">Status</div>
              <div className="realtime-trend">Now</div>
            </div>
          </div>
        </div>
      </div>
      
      <div className="scores-section">
        <div className="section-header">
          <h2>Reputation Scores</h2>
          <div className="header-actions">
            <button onClick={loadData} className="refresh-btn" disabled={isRefreshing}>
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>
        
        {!isConnected && (
          <div className="view-only-notice">
            <div className="notice-icon">👀</div>
            <div className="notice-content">
              <h4>View Only</h4>
              <p>Connect wallet to enable:</p>
              <ul>
                <li>• Create scores with FHE</li>
                <li>• Decrypt and verify data</li>
              </ul>
            </div>
          </div>
        )}
        
        <div className="scores-list">
          {scores.length === 0 ? (
            <div className="no-scores">
              <p>No scores found</p>
              <button className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                onClick={handleCreateClick}
                title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM init..." : ""}
              >
                {!isConnected ? "Connect to Create" : "Create First Score"}
              </button>
            </div>
          ) : scores.map((score, index) => (
            <div className={`score-item ${selectedScore?.id === score.id ? "selected" : ""} ${score.isVerified ? "verified" : ""}`} 
              key={index}
              onClick={() => setSelectedScore(score)}
            >
              <div className="score-header">
                <div className="score-name">{score.name}</div>
                <div className={`score-status ${score.isVerified ? "verified" : "pending"}`}>
                  {score.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                </div>
              </div>
              <div className="score-meta">
                <span>Public Data: {score.publicData1}</span>
                <span>{new Date(score.timestamp * 1000).toLocaleDateString()}</span>
              </div>
              <div className="score-creator">Creator: {score.creator.substring(0, 6)}...{score.creator.substring(38)}</div>
            </div>
          ))}
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateScore 
          onSubmit={createScore} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingScore} 
          scoreData={newScoreData} 
          setScoreData={setNewScoreData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedScore && (
        <ScoreDetailModal 
          score={selectedScore} 
          onClose={() => { 
            setSelectedScore(null); 
            setDecryptedValue(null); 
          }} 
          decryptedValue={decryptedValue} 
          setDecryptedValue={setDecryptedValue} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => decryptScore(selectedScore.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateScore: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  scoreData: any;
  setScoreData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, scoreData, setScoreData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'score') {
      const intValue = value.replace(/[^\d]/g, '');
      setScoreData({ ...scoreData, [name]: intValue });
    } else {
      setScoreData({ ...scoreData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-score-modal">
        <div className="modal-header">
          <h2>New Reputation Score</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Score encrypted with FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Name *</label>
            <input 
              type="text" 
              name="name" 
              value={scoreData.name} 
              onChange={handleChange} 
              placeholder="Enter name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Score (Integer) *</label>
            <input 
              type="number" 
              name="score" 
              value={scoreData.score} 
              onChange={handleChange} 
              placeholder="Enter score..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted</div>
          </div>
          
          <div className="form-group">
            <label>Description</label>
            <textarea 
              name="description" 
              value={scoreData.description} 
              onChange={handleChange} 
              placeholder="Enter description..." 
              rows={3}
            />
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !scoreData.name || !scoreData.score} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Creating..." : "Create Score"}
          </button>
        </div>
      </div>
    </div>
  );
};

const ScoreDetailModal: React.FC<{
  score: ReputationData;
  onClose: () => void;
  decryptedValue: number | null;
  setDecryptedValue: (value: number | null) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ score, onClose, decryptedValue, setDecryptedValue, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedValue !== null) { 
      setDecryptedValue(null); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedValue(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="score-detail-modal">
        <div className="modal-header">
          <h2>Score Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="score-info">
            <div className="info-item">
              <span>Name:</span>
              <strong>{score.name}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{score.creator.substring(0, 6)}...{score.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Created:</span>
              <strong>{new Date(score.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Public Data:</span>
              <strong>{score.publicData1}</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Score</h3>
            
            <div className="data-row">
              <div className="data-label">Score Value:</div>
              <div className="data-value">
                {score.isVerified && score.decryptedScore ? 
                  `${score.decryptedScore} (Verified)` : 
                  decryptedValue !== null ? 
                  `${decryptedValue} (Decrypted)` : 
                  "🔒 FHE Encrypted"
                }
              </div>
              {!isConnected ? (
                <button className="decrypt-btn disabled" title="Connect wallet">
                  🔐 Connect
                </button>
              ) : !isFhevmInitialized ? (
                <button className="decrypt-btn disabled" title="FHEVM init">
                  ⏳ Init...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(score.isVerified || decryptedValue !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : score.isVerified ? (
                    "✅ Verified"
                  ) : decryptedValue !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Encryption</strong>
                <p>Data encrypted on-chain. Verify to decrypt and check signatures.</p>
              </div>
            </div>
          </div>
          
          <div className="description-section">
            <h3>Description</h3>
            <p>{score.description || "No description"}</p>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!score.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;