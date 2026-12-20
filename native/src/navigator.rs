use std::collections::HashMap;
use std::io;
use std::sync::Arc;

use ruffle_core::backend::navigator::{
    NavigationMethod, NavigatorBackend, OwnedFuture, Request, SuccessResponse,
};
use ruffle_core::loader::Error as LoaderError;
use ruffle_core::socket::{ConnectionState, SocketAction, SocketHandle};
use ruffle_core::backend::navigator::ErrorResponse;
use url::Url;

use crate::metrics::LogRingBuffer;

/// Offline NavigatorBackend serving bundled ZIP/relative SWF assets directly from memory
/// while cleanly blocking external HTTP/socket telemetry requests.
pub struct OfflineNavigatorBackend {
    virtual_files: Arc<HashMap<String, Vec<u8>>>,
    sandbox_block_external: bool,
    logs: Arc<LogRingBuffer>,
}

impl OfflineNavigatorBackend {
    pub fn new(
        virtual_files: Arc<HashMap<String, Vec<u8>>>,
        sandbox_block_external: bool,
        logs: Arc<LogRingBuffer>,
    ) -> Self {
        Self {
            virtual_files,
            sandbox_block_external,
            logs,
        }
    }
}

struct StaticAssetResponse {
    url: String,
    body: Vec<u8>,
}

impl SuccessResponse for StaticAssetResponse {
    fn url(&self) -> std::borrow::Cow<str> {
        std::borrow::Cow::Borrowed(&self.url)
    }
    fn set_url(&mut self, url: String) {
        self.url = url;
    }
    fn body(self: Box<Self>) -> OwnedFuture<Vec<u8>, LoaderError> {
        let data = self.body;
        Box::pin(async move { Ok(data) })
    }
    fn text_encoding(&self) -> Option<&'static ruffle_core::encoding_rs::Encoding> {
        None
    }
    fn status(&self) -> (u16, bool) {
        (200, false)
    }
    fn expected_length(&self) -> Result<Option<u64>, LoaderError> {
        Ok(Some(self.body.len() as u64))
    }
    fn next_chunk(&mut self) -> OwnedFuture<Option<Vec<u8>>, LoaderError> {
        let chunk = if self.body.is_empty() {
            None
        } else {
            Some(std::mem::take(&mut self.body))
        };
        Box::pin(async move { Ok(chunk) })
    }
}

impl NavigatorBackend for OfflineNavigatorBackend {
    fn navigate_to_url(
        &self,
        url: &str,
        _target: &str,
        _vars_method: Option<(NavigationMethod, ruffle_core::indexmap::IndexMap<String, String>)>,
    ) {
        self.logs.push("WARN", "Navigator", &format!("Blocked navigate_to_url in offline mode: {url}"));
    }

    fn fetch(&self, request: Request) -> OwnedFuture<Box<dyn SuccessResponse>, ErrorResponse> {
        let url_str = request.url().to_string();
        let file_key = url_str
            .rsplit('/')
            .next()
            .unwrap_or(&url_str)
            .split('?')
            .next()
            .unwrap_or(&url_str)
            .to_lowercase();

        if let Some(bytes) = self.virtual_files.get(&file_key) {
            let body = bytes.clone();
            let resolved_url = url_str.clone();
            return Box::pin(async move {
                Ok(Box::new(StaticAssetResponse {
                    url: resolved_url,
                    body,
                }) as Box<dyn SuccessResponse>)
            });
        }

        if self.sandbox_block_external {
            self.logs.push("WARN", "VirtualFS", &format!("Blocked offline external fetch: {url_str}"));
        }

        Box::pin(async move {
            Err(ErrorResponse {
                url: url_str,
                error: LoaderError::IoError(io::Error::new(
                    io::ErrorKind::NotFound,
                    "Asset not present in offline SWF/ZIP package",
                )),
            })
        })
    }

    fn resolve_url(&self, url: &str) -> Result<Url, url::ParseError> {
        Url::parse(url).or_else(|_| Url::parse(&format!("file:///offline/{}", url.trim_start_matches('/'))))
    }

    fn spawn_future(&mut self, future: OwnedFuture<(), LoaderError>) {
        // Drive small offline asset futures immediately on the local executor
        if let Err(e) = futures::executor::block_on(future) {
            self.logs.push("WARN", "Navigator", &format!("Async loader error: {e}"));
        }
    }

    fn pre_process_url(&self, url: Url) -> Url {
        url
    }

    fn connect_socket(
        &mut self,
        _host: String,
        _port: u16,
        _timeout: std::time::Duration,
        handle: SocketHandle,
        _receiver: std::sync::mpsc::Receiver<Vec<u8>>,
        sender: std::sync::mpsc::Sender<SocketAction>,
    ) {
        let _ = sender.send(SocketAction::Connect(handle, ConnectionState::Failed));
        self.logs.push("WARN", "Socket", "Blocked XMLSocket connection in offline sandbox.");
    }
}
