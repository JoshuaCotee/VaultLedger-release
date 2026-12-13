fn main() {
    #[cfg(target_os = "macos")]
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        build_biometrics();
    }
    tauri_build::build()
}

#[cfg(target_os = "macos")]
fn build_biometrics() {
    use std::{env, path::PathBuf, process::Command};
    let source = "src/platform/Biometrics.swift";
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
        "aarch64" => "arm64",
        "x86_64" => "x86_64",
        _ => panic!("Unsupported macOS architecture"),
    };
    let sdk = Command::new("xcrun")
        .args(["--sdk", "macosx", "--show-sdk-path"])
        .output()
        .unwrap();
    assert!(sdk.status.success(), "macOS SDK unavailable");
    let sdk = String::from_utf8(sdk.stdout).unwrap();
    let sdk = sdk.trim();
    println!("cargo:rerun-if-changed={source}");
    let status = Command::new("xcrun")
        .args([
            "swiftc",
            "-parse-as-library",
            "-O",
            "-emit-library",
            "-static",
            "-sdk",
            sdk,
            "-target",
            &format!("{arch}-apple-macosx13.0"),
            source,
            "-o",
        ])
        .arg(out.join("libVaultBiometrics.a"))
        .status()
        .expect("Swift compiler unavailable");
    assert!(status.success(), "Failed to compile macOS biometrics");
    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rustc-link-search=native={sdk}/usr/lib/swift");
    println!("cargo:rustc-link-lib=static=VaultBiometrics");
}
