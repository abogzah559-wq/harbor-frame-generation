/** Makes and drops the addresses of pictures, see address.ts. */
const here = self as unknown as { onmessage: (e: MessageEvent<{ id: number; blob: Blob } | { drop: string }>) => void; postMessage: (m: unknown) => void };
here.onmessage = ({ data }) => {
  if ("drop" in data) URL.revokeObjectURL(data.drop);
  else here.postMessage({ id: data.id, url: URL.createObjectURL(data.blob) });
};
here.postMessage({ ready: true });
export {};
