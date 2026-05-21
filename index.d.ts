type Resolution =
  | "640x360"
  | "1280x720"
  | "1920x1080"

export interface DownloaderResult {
  finalBlob: Blob
  nameforblob: string
}

export declare function createDownloader(
  manifest: string,
  resolution: Resolution,
  localDownload: boolean,
  nameforblob: string
): Promise<DownloaderResult>
export declare function getFinalBlob(
  key: IDBValidKey
): Promise<Blob | undefined>