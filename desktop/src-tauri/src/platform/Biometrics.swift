import CryptoKit
import Foundation
import LocalAuthentication
import Security

@_cdecl("vl_biometry_type")
public func biometryType() -> Int32 {
    let context = LAContext()
    guard SecureEnclave.isAvailable,
          context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
    else { return 0 }
    switch context.biometryType {
    case .touchID: return 1
    case .faceID: return 2
    default: return 0
    }
}

// A fresh context for each operation prevents an earlier approval from unlocking
// a later session. Only the Secure Enclave can use the opaque private key handle.
@_cdecl("vl_biometry_key")
public func biometryKey(
    _ handle: UnsafeMutablePointer<UInt8>, _ length: Int, _ capacity: Int,
    _ output: UnsafeMutablePointer<UInt8>, _ interactive: Bool
) -> Int {
    let enrolling = length == 0
    let context = LAContext()
    defer { context.invalidate() }
    context.interactionNotAllowed = !interactive
    context.localizedFallbackTitle = ""
    context.localizedReason = enrolling
        ? "Set up biometric unlock for VaultLedger"
        : "Unlock your VaultLedger vault"
    do {
        let reference: Data
        let peer: P256.KeyAgreement.PublicKey
        if enrolling {
            guard let access = SecAccessControlCreateWithFlags(
                nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
                [.privateKeyUsage, .biometryCurrentSet], nil
            ) else { return -1 }
            let generated = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access)
            reference = generated.dataRepresentation
            // Keep only the public part of a fresh, one-use ECDH peer.
            peer = P256.KeyAgreement.PrivateKey().publicKey
        } else {
            guard length > 65, length <= capacity else { return -1 }
            peer = try P256.KeyAgreement.PublicKey(x963Representation: Data(bytes: handle, count: 65))
            reference = Data(bytes: handle.advanced(by: 65), count: length - 65)
        }
        let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(
            dataRepresentation: reference, authenticationContext: context
        )
        // This private key operation itself requires the enrolled biometric.
        let shared = try key.sharedSecretFromKeyAgreement(with: peer)
        let derived = shared.hkdfDerivedSymmetricKey(
            using: SHA256.self, salt: key.publicKey.x963Representation,
            sharedInfo: Data("VaultLedger/macOS/biometric/v1".utf8), outputByteCount: 32
        )
        let encoded = peer.x963Representation + reference
        guard encoded.count <= capacity else { return -1 }
        encoded.copyBytes(to: handle, count: encoded.count)
        derived.withUnsafeBytes { output.update(from: $0.bindMemory(to: UInt8.self).baseAddress!, count: 32) }
        return encoded.count
    } catch let error as LAError {
        switch error.code {
        case .userCancel, .systemCancel, .appCancel, .userFallback: return -2
        case .notInteractive: return -3
        default: return -1
        }
    } catch {
        return -1
    }
}
