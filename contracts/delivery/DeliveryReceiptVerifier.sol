// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

contract DeliveryReceiptVerifier is EIP712 {
    struct Receipt {
        uint256 pieceId;
        uint256 amount;
        uint48 signedAt;
    }

    bytes32 public constant RECEIPT_TYPEHASH = keccak256("Receipt(uint256 pieceId,uint256 amount,uint48 signedAt)");
    uint48 public constant RECEIPT_VALIDITY = 1 days;

    error ReceiptFromTheFuture(uint48 signedAt);
    error ReceiptExpired(uint48 signedAt, uint48 validUntil);
    error InvalidReceiptSignature(address expectedSigner);

    constructor() EIP712("MaterialPassportDelivery", "1") {}

    function hashReceipt(uint256 pieceId, uint256 amount, uint48 signedAt) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(RECEIPT_TYPEHASH, pieceId, amount, signedAt)));
    }

    function verifyReceipt(
        address expectedSigner,
        uint256 pieceId,
        uint256 amount,
        uint48 signedAt,
        bytes calldata signature 
    ) external view returns (bytes32 digest) {
        if (signedAt > block.timestamp) revert ReceiptFromTheFuture(signedAt);
        uint48 validUntil = signedAt + RECEIPT_VALIDITY;
        if (block.timestamp > validUntil) revert ReceiptExpired(signedAt, validUntil);

        digest = hashReceipt(pieceId, amount, signedAt);
        if (!SignatureChecker.isValidSignatureNow(expectedSigner, digest, signature)) {
            revert InvalidReceiptSignature(expectedSigner);
        }
    }
}