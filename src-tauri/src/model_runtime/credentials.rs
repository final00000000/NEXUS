//! Windows Credential Manager is the only production secret store.
use crate::database::Result;
use zeroize::Zeroizing;

pub fn reference(model_id: &str, endpoint: &str, provider: &str) -> String {
    use sha2::{Digest, Sha256};
    let digest = Sha256::digest(format!("{provider}\n{endpoint}").as_bytes());
    let hash: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    format!("NEXUS/model/{model_id}/{hash}")
}

#[cfg(windows)]
mod native {
    use super::*;
    use windows_sys::Win32::{
        Foundation::{GetLastError, ERROR_NOT_FOUND},
        Security::Credentials::*,
    };
    fn target(value: &str) -> Result<Vec<u16>> {
        if !value.starts_with("NEXUS/model/") || value.contains('\0') || value.len() > 512 {
            return Err("CREDENTIAL_REFERENCE".into());
        }
        Ok(value.encode_utf16().chain(Some(0)).collect())
    }
    pub fn read(name: &str) -> Result<Option<Zeroizing<String>>> {
        let target = target(name)?;
        let mut pointer = std::ptr::null_mut();
        // SAFETY: target is terminated UTF-16; Windows owns the returned allocation.
        if unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut pointer) } == 0 {
            return if unsafe { GetLastError() } == ERROR_NOT_FOUND {
                Ok(None)
            } else {
                Err("CREDENTIAL_READ".into())
            };
        }
        // SAFETY: successful CredReadW returns a valid CREDENTIALW and byte buffer.
        let result = unsafe {
            let credential = &*pointer;
            if credential.CredentialBlobSize == 0
                || credential.CredentialBlobSize > 2560
                || credential.CredentialBlob.is_null()
            {
                Err("CREDENTIAL_INVALID".into())
            } else {
                let bytes = std::slice::from_raw_parts_mut(
                    credential.CredentialBlob,
                    credential.CredentialBlobSize as usize,
                );
                let decoded = std::str::from_utf8(bytes)
                    .map(|s| Some(Zeroizing::new(s.to_owned())))
                    .map_err(|_| "CREDENTIAL_INVALID".into());
                zeroize::Zeroize::zeroize(bytes);
                decoded
            }
        };
        // SAFETY: release exactly the allocation returned by CredReadW.
        unsafe { CredFree(pointer.cast()) };
        result
    }
    pub fn write(name: &str, secret: &str) -> Result<()> {
        if secret.is_empty() || secret.len() > 2560 || !secret.bytes().all(|b| b.is_ascii_graphic())
        {
            return Err("CREDENTIAL_INVALID".into());
        }
        let mut target = target(name)?;
        let mut blob = Zeroizing::new(secret.as_bytes().to_vec());
        let credential = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: target.as_mut_ptr(),
            CredentialBlobSize: blob.len() as u32,
            CredentialBlob: blob.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            ..Default::default()
        };
        // SAFETY: all buffers outlive the call; Windows copies the blob.
        if unsafe { CredWriteW(&credential, 0) } == 0 {
            Err("CREDENTIAL_WRITE".into())
        } else {
            Ok(())
        }
    }
    pub fn delete(name: &str) -> Result<()> {
        let target = target(name)?;
        // SAFETY: target is terminated UTF-16.
        if unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) } == 0
            && unsafe { GetLastError() } != ERROR_NOT_FOUND
        {
            Err("CREDENTIAL_DELETE".into())
        } else {
            Ok(())
        }
    }
}
#[cfg(windows)]
pub use native::{delete, read, write};
#[cfg(not(windows))]
pub fn read(_: &str) -> Result<Option<Zeroizing<String>>> {
    Err("CREDENTIAL_PLATFORM".into())
}
#[cfg(not(windows))]
pub fn write(_: &str, _: &str) -> Result<()> {
    Err("CREDENTIAL_PLATFORM".into())
}
#[cfg(not(windows))]
pub fn delete(_: &str) -> Result<()> {
    Err("CREDENTIAL_PLATFORM".into())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    #[test]
    fn isolated_windows_credential_roundtrip() {
        let name = reference(
            &format!("test-{}", uuid::Uuid::new_v4()),
            "https://example.invalid",
            "openai",
        );
        assert!(read(&name).unwrap().is_none());
        write(&name, "nexus-test-only-not-a-real-key").unwrap();
        let result = read(&name).unwrap().unwrap();
        delete(&name).unwrap();
        assert_eq!(result.as_str(), "nexus-test-only-not-a-real-key");
        assert!(read(&name).unwrap().is_none());
        assert_ne!(
            name,
            reference("other", "https://example.invalid", "openai")
        );
    }
}
