pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract GhostReputationScore is ZamaEthereumConfig {
    
    // User reputation data structure
    struct ReputationData {
        address user;                    
        euint32 encryptedScore;        
        uint256 publicBehavior1;          
        uint256 publicBehavior2;          
        string description;            
        address creator;               
        uint256 timestamp;             
        uint32 decryptedScore; 
        bool isVerified; 
    }
    
    // Mapping to store reputation data by user address
    mapping(address => ReputationData) public reputationData;
    
    // Array to store all user addresses with reputation data
    address[] public reputationAddresses;
    
    // Events for reputation creation and verification
    event ReputationCreated(address indexed user, address indexed creator);
    event DecryptionVerified(address indexed user, uint32 decryptedScore);
    
    // Constructor to initialize the contract
    constructor() ZamaEthereumConfig() {
    }
    
    // Function to create reputation data for a user
    function createReputation(
        address user,
        externalEuint32 encryptedScore,
        bytes calldata inputProof,
        uint256 publicBehavior1,
        uint256 publicBehavior2,
        string calldata description
    ) external {
        // Check if reputation data already exists for the user
        require(reputationData[user].user == address(0), "Reputation data already exists");
        
        // Validate the encrypted input
        require(FHE.isInitialized(FHE.fromExternal(encryptedScore, inputProof)), "Invalid encrypted input");
        
        // Store the reputation data
        reputationData[user] = ReputationData({
            user: user,
            encryptedScore: FHE.fromExternal(encryptedScore, inputProof),
            publicBehavior1: publicBehavior1,
            publicBehavior2: publicBehavior2,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedScore: 0,
            isVerified: false
        });
        
        // Allow this contract to access the encrypted score
        FHE.allowThis(reputationData[user].encryptedScore);
        
        // Make the encrypted score publicly decryptable
        FHE.makePubliclyDecryptable(reputationData[user].encryptedScore);
        
        // Add the user address to the reputation addresses array
        reputationAddresses.push(user);
        
        // Emit the ReputationCreated event
        emit ReputationCreated(user, msg.sender);
    }
    
    // Function to verify the decryption of a user's reputation score
    function verifyDecryption(
        address user, 
        bytes memory abiEncodedClearScore,
        bytes memory decryptionProof
    ) external {
        // Check if reputation data exists for the user
        require(reputationData[user].user != address(0), "Reputation data does not exist");
        // Check if the reputation score is already verified
        require(!reputationData[user].isVerified, "Data already verified");
        
        // Prepare the ciphertext for signature verification
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(reputationData[user].encryptedScore);
        
        // Verify the decryption proof
        FHE.checkSignatures(cts, abiEncodedClearScore, decryptionProof);
        
        // Decode the clear score value
        uint32 decodedScore = abi.decode(abiEncodedClearScore, (uint32));
        
        // Update the reputation data with the decrypted score and verification status
        reputationData[user].decryptedScore = decodedScore;
        reputationData[user].isVerified = true;
        
        // Emit the DecryptionVerified event
        emit DecryptionVerified(user, decodedScore);
    }
    
    // Function to get the encrypted reputation score of a user
    function getEncryptedScore(address user) external view returns (euint32) {
        // Check if reputation data exists for the user
        require(reputationData[user].user != address(0), "Reputation data does not exist");
        return reputationData[user].encryptedScore;
    }
    
    // Function to get the reputation data of a user
    function getReputationData(address user) external view returns (
        uint256 publicBehavior1,
        uint256 publicBehavior2,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedScore
    ) {
        // Check if reputation data exists for the user
        require(reputationData[user].user != address(0), "Reputation data does not exist");
        ReputationData storage data = reputationData[user];
        
        return (
            data.publicBehavior1,
            data.publicBehavior2,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedScore
        );
    }
    
    // Function to get all user addresses with reputation data
    function getAllReputationAddresses() external view returns (address[] memory) {
        return reputationAddresses;
    }
    
    // Function to check if the contract is available
    function isAvailable() public pure returns (bool) {
        return true;
    }
}