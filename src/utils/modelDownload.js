import { LoaderUtils } from 'three';

const JSON_SHARE = 0.15;
const UNKNOWN_FILE_BYTES = 150 * 1024;
const MAX_PARALLEL_DOWNLOADS = 6;

async function readResponse(response, onBytes) {
  if (!response.ok) throw new Error(`Failed to download ${response.url}: ${response.status}`);
  if (!response.body) {
    const blob = await response.blob();
    onBytes(blob.size);
    return blob;
  }
  const reader = response.body.getReader();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.byteLength);
  }
  return new Blob(chunks);
}

// Content-Length counts compressed bytes, so it can't size a compressed response.
function getDeclaredBytes(response) {
  if (response.headers.get('content-encoding')) return null;
  return Number(response.headers.get('content-length')) || null;
}

// Downloads a glTF and every file it references, reporting real progress from 0 to 1.
// GLTFLoader only reports progress for the .gltf file, not its geometry or textures.
export async function downloadModel(modelUrl, onProgress, signal) {
  let reported = 0;
  const report = (fraction) => {
    reported = Math.max(reported, Math.min(fraction, 1));
    onProgress(reported);
  };

  const jsonResponse = await fetch(modelUrl, { signal });
  const jsonBytes = getDeclaredBytes(jsonResponse);
  let jsonReceived = 0;
  const jsonBlob = await readResponse(jsonResponse, (bytes) => {
    jsonReceived += bytes;
    if (jsonBytes) report((jsonReceived / jsonBytes) * JSON_SHARE);
  });
  const gltfText = await jsonBlob.text();
  report(JSON_SHARE);

  const gltf = JSON.parse(gltfText);
  const basePath = LoaderUtils.extractUrlBase(modelUrl);
  const isExternal = (entry) => entry.uri && !entry.uri.startsWith('data:');
  const files = [
    ...(gltf.buffers || []).filter(isExternal).map((entry) => ({ uri: entry.uri, expected: entry.byteLength })),
    ...(gltf.images || []).filter(isExternal).map((entry) => ({ uri: entry.uri, expected: UNKNOWN_FILE_BYTES }))
  ].map((file) => ({ ...file, url: LoaderUtils.resolveURL(file.uri, basePath), received: 0 }));

  const reportFiles = () => {
    const expected = files.reduce((sum, file) => sum + Math.max(file.expected, file.received), 0);
    const received = files.reduce((sum, file) => sum + file.received, 0);
    report(JSON_SHARE + (1 - JSON_SHARE) * (expected ? received / expected : 1));
  };

  const blobUrls = new Map();
  const dispose = () => {
    blobUrls.forEach((blobUrl) => URL.revokeObjectURL(blobUrl));
    blobUrls.clear();
  };

  try {
    let nextFile = 0;
    const downloadNext = async () => {
      while (nextFile < files.length) {
        const file = files[nextFile++];
        const response = await fetch(file.url, { signal });
        file.expected = getDeclaredBytes(response) ?? file.expected;
        const blob = await readResponse(response, (bytes) => {
          file.received += bytes;
          reportFiles();
        });
        file.expected = file.received;
        blobUrls.set(file.url, URL.createObjectURL(blob));
        reportFiles();
      }
    };
    await Promise.all(Array.from({ length: MAX_PARALLEL_DOWNLOADS }, downloadNext));
  } catch (error) {
    dispose();
    throw error;
  }

  report(1);
  return { gltfText, basePath, blobUrls, dispose };
}
