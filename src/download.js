// {
//   resolution: "1280x720",
//   codec: "avc1.640020",
//   audioGroup: "a1",
//   url: "v6/prog_index.m3u8"
//  }
// #EXT-X-STREAM-INF:...
// RESOLUTION=1280x720
// AUDIO="a1"
// v6/prog_index.m3u8

// import { data } from "./download.js";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile } from "@ffmpeg/util";
export async function createDownloader(
  manifest,
  resolution,
  localDownload,
  nameforblob,
) {
  let finalBlob;

  const response = await fetch(manifest);
  const data = await response.text();


  function parseMasterPlaylist(manifest) {
    const lines = manifest
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const result = {
      videoVariants: [],
      audioGroups: [],
      subtitles: [],
      iframeStreams: [],
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // =========================
      // VIDEO VARIANTS
      // =========================

      if (line.startsWith("#EXT-X-STREAM-INF")) {
        const url = lines[i + 1];

        const bandwidth = line.match(/BANDWIDTH=(\d+)/)?.[1];

        const averageBandwidth = line.match(/AVERAGE-BANDWIDTH=(\d+)/)?.[1];

        const resolution = line.match(/RESOLUTION=([^,]+)/)?.[1];

        const frameRate = line.match(/FRAME-RATE=([^,]+)/)?.[1];

        const codecs = line.match(/CODECS="([^"]+)"/)?.[1];

        const audioGroup = line.match(/AUDIO="([^"]+)"/)?.[1];

        const subtitles = line.match(/SUBTITLES="([^"]+)"/)?.[1];

        const closedCaptions = line.match(/CLOSED-CAPTIONS="([^"]+)"/)?.[1];

        result.videoVariants.push({
          bandwidth: bandwidth ? Number(bandwidth) : null,

          averageBandwidth: averageBandwidth ? Number(averageBandwidth) : null,

          resolution,

          frameRate: frameRate ? Number(frameRate) : null,

          codecs: codecs ? codecs.split(",") : [],

          audioGroup,
          subtitles,
          closedCaptions,

          url,
        });
      }

      // =========================
      // AUDIO / SUBTITLES
      // =========================

      if (line.startsWith("#EXT-X-MEDIA")) {
        const type = line.match(/TYPE=([^,]+)/)?.[1];

        const groupId = line.match(/GROUP-ID="([^"]+)"/)?.[1];

        const language = line.match(/LANGUAGE="([^"]+)"/)?.[1];

        const name = line.match(/NAME="([^"]+)"/)?.[1];

        const channels = line.match(/CHANNELS="([^"]+)"/)?.[1];

        const uri = line.match(/URI="([^"]+)"/)?.[1];

        const entry = {
          type,
          groupId,
          language,
          name,
          channels,
          uri,
        };

        if (type === "AUDIO") {
          result.audioGroups.push(entry);
        }

        if (type === "SUBTITLES") {
          result.subtitles.push(entry);
        }
      }

      // =========================
      // IFRAME STREAMS
      // =========================

      if (line.startsWith("#EXT-X-I-FRAME-STREAM-INF")) {
        const bandwidth = line.match(/BANDWIDTH=(\d+)/)?.[1];

        const averageBandwidth = line.match(/AVERAGE-BANDWIDTH=(\d+)/)?.[1];

        const resolution = line.match(/RESOLUTION=([^,]+)/)?.[1];

        const codecs = line.match(/CODECS="([^"]+)"/)?.[1];

        const uri = line.match(/URI="([^"]+)"/)?.[1];

        result.iframeStreams.push({
          bandwidth: bandwidth ? Number(bandwidth) : null,

          averageBandwidth: averageBandwidth ? Number(averageBandwidth) : null,

          resolution,

          codecs: codecs ? codecs.split(",") : [],

          uri,
        });
      }
    }

    return result;
  }

  const parsed = parseMasterPlaylist(data);


  // ===============================
  // CREATE STREAM SESSION
  // ===============================

  function createStreamSession(parsedManifest) {
    return {
      parsedManifest,

      // ===========================
      // GET ALL AVAILABLE QUALITIES
      // ===========================

      getQualities() {
        return parsedManifest.videoVariants.map((variant) => ({
          resolution: variant.resolution,
          bandwidth: variant.bandwidth,
          codecs: variant.codecs,
          audioGroup: variant.audioGroup,
        }));
      },

      // ===========================
      // FIND SPECIFIC QUALITY
      // ===========================

      selectQuality(resolution) {
        return parsedManifest.videoVariants.find(
          (variant) => variant.resolution === resolution,
        );
      },

      // ===========================
      // GET BEST QUALITY
      // ===========================

      getBestQuality() {
        return [...parsedManifest.videoVariants].sort(
          (a, b) => b.bandwidth - a.bandwidth,
        )[0];
      },

      // ===========================
      // GET LOWEST QUALITY
      // ===========================

      getLowestQuality() {
        return [...parsedManifest.videoVariants].sort(
          (a, b) => a.bandwidth - b.bandwidth,
        )[0];
      },

      // ===========================
      // GET AUDIO TRACKS
      // ===========================

      getAudioTracks() {
        return parsedManifest.audioGroups;
      },

      // ===========================
      // MATCH AUDIO TO VIDEO
      // ===========================

      getAudioForVariant(variant) {
        return parsedManifest.audioGroups.find(
          (audio) => audio.groupId === variant.audioGroup,
        );
      },
    };
  }

  function userSelect(b, data) {
    const stream = createStreamSession(parsed);
    const video = stream.selectQuality(data);
    const audio = stream.getAudioForVariant(video);

    return {
      url_Video: resolveUrl(b, video.url),
      url_Audeo: resolveUrl(b, audio.uri),
    };
  }
  async function data2(b) {
    const obj = userSelect(`${manifest}`, `${resolution}`);
    const res = await fetch(obj.url_Video);
    const data = await res.arrayBuffer();
    const res2 = await fetch(obj.url_Audeo);
    const data2 = await res2.arrayBuffer();
    const url = new Blob([data]);
    const url2 = new Blob([data2]);
    // const res = await fetch(
    //   'blob:https://devstreaming-cdn.apple.com/26fba1ac-8174-4dfd-ba2d-54d4bd09d479'
    // )

    const text = await url.text();
    const text2 = await url2.text();
  
    // =========================================
    // EXTRACT ONLY .ts FILES
    // =========================================

    function extractTSFiles(text) {
      const lines = text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const tsFiles = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // =============================
        // ONLY TAKE .ts FILES
        // =============================

        if (line.endsWith(".ts")) {
          tsFiles.push(line);
        }
      }

      return tsFiles;
    }

    // =========================================
    // EXAMPLE
    // =========================================

    const tsFiles = extractTSFiles(text);

        // const chunks = [];

    // for (const value of tsFiles) {
    //   const url = resolveUrl(obj.url_Video, value);

    //   const res = await fetch(url);

    //   const chunk = await res.arrayBuffer();

    //   chunks.push(chunk);
    // }
    //    const url7 = resolveUrl(obj.url_Video, tsFiles[0]);
    //     const res7 = await fetch(url7);
    //     const chunk7 = await res7.arrayBuffer();
    //       const url17 = new Blob([chunk7]);
    // console.log(url17);

    // const blob = new Blob(chunk);
    // console.log("ok", ts);
    // const blob3 = new Blob(ts);
    // console.log(blob3);
    // const url3 = URL.createObjectURL(blob3);
    // console.log(url3);
    // =========================================
    // EXTRACT ONLY .aac FILES
    // =========================================

    function extractAACFiles(manifest) {
      const lines = manifest
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const aacFiles = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // =============================
        // ONLY TAKE .aac FILES
        // =============================

        if (line.endsWith(".aac")) {
          aacFiles.push(line);
        }
      }

      return aacFiles;
    }

    // =========================================
    // EXAMPLE
    // =========================================

    const aacFiles = extractAACFiles(text2);


    const audioBuffers = [];

    for (const file of aacFiles) {
      const url = resolveUrl(obj.url_Audeo, file);

      const response = await fetch(url);

      const buffer = await response.arrayBuffer();

      audioBuffers.push(buffer);
    }

    const finalAudio = new Blob(audioBuffers, {
      type: "audio/aac",
    });
    //    const url8 = resolveUrl(obj.url_Audeo, aacFiles[0]);
    //     const res8 = await fetch(url8);
    //     const chunk8 = await res8.arrayBuffer();
    //       const url18 = new Blob([chunk8]);
    // console.log(url18);

    // ==============================
    // DOWNLOAD FINAL MP4
    // ==============================

    // saveBlob(
    //   finalBlob,
    //   "final.mp4"
    // )
    //   for (let i = 0; i < aacFiles.length; i++) {
    //     const url8 = resolveUrl(obj.url_Audeo, aacFiles[i]);
    //     console.log(url8);
    //     const res8 = await fetch(url8);
    //     const chunk8 = await res8.arrayBuffer();
    //     const url18 = new Blob([chunk8]);
    //     console.log(url18);
    //     const url7 = resolveUrl(obj.url_Video, tsFiles[i]);
    //     console.log(url7);
    //     const res7 = await fetch(url7);
    //     const chunk7 = await res7.arrayBuffer();
    //     const url17 = new Blob([chunk7]);
    //     console.log(url17);
    //     await wasm(url17, url18, i);
    //   }

    const videoBuffers = [];

    for (const file of tsFiles) {
      const url = resolveUrl(obj.url_Video, file);

      const response = await fetch(url);

      const buffer = await response.arrayBuffer();

      videoBuffers.push(buffer);
    }

    const finalVideo = new Blob(videoBuffers, {
      type: "video/mp2t",
    });

    await wasm(finalVideo, finalAudio, nameforblob);
  }

  async function wasm(videoBlob, audioBlob, i) {
    const ffmpeg = new FFmpeg();

    // ==============================
    // LOAD FFMPEG
    // ==============================

    await ffmpeg.load();

    // ==============================
    // WRITE VIDEO FILE
    // ==============================

    await ffmpeg.writeFile(
      "video.ts",

      await fetchFile(videoBlob),
    );

    // ==============================
    // WRITE AUDIO FILE
    // ==============================

    await ffmpeg.writeFile(
      "audio.aac",

      await fetchFile(audioBlob),
    );

    // ==============================
    // MUX AUDIO + VIDEO
    // ==============================

    await ffmpeg.exec([
      "-i",
      "video.ts",

      "-i",
      "audio.aac",

      "-c:v",
      "copy",

      "-c:a",
      "aac",

      "final.mp4",
    ]);

    // ==============================
    // READ FINAL MP4
    // ==============================

    const data = await ffmpeg.readFile("final.mp4");

    // ==============================
    // CREATE MP4 BLOB
    // ==============================

    finalBlob = new Blob([data.buffer], {
      type: "video/mp4",
    });

   

    if (localDownload) {
      const urlv = URL.createObjectURL(finalBlob);

      const a = document.createElement("a");

      a.href = urlv;

      a.download = "v.mp4";

      document.body.appendChild(a);

      a.click();

      a.remove();

      URL.revokeObjectURL(urlv);
    }
    // const db = await openDB()

    function openDB() {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open("videoDB", 1);

        request.onupgradeneeded = () => {
          const db = request.result;

          db.createObjectStore("chunks");
        };

        request.onsuccess = () => {
          resolve(request.result);
        };

        request.onerror = reject;
      });
    }
    const db = await openDB();

    await saveChunk(db, i, finalBlob);

    function saveChunk(db, key, chunk) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction("chunks", "readwrite");

        const store = tx.objectStore("chunks");

        store.put(chunk, key);

        tx.oncomplete = resolve;

        tx.onerror = reject;
      });
    }
    // function getChunk(db, key) {

    //   return new Promise((resolve, reject) => {

    //     const tx =
    //       db.transaction("chunks")

    //     const store =
    //       tx.objectStore("chunks")

    //     const req = store.get(key)

    //     req.onsuccess = () =>
    //       resolve(req.result)

    //     req.onerror = reject
    //   })
    // }
    //   console.log("saved")

    // ==============================
    // DOWNLOAD FINAL MP4
    // ==============================
  }

  data2(`${manifest}`);

  function resolveUrl(baseUrl, relativePath) {
    return new URL(relativePath, baseUrl).href;
  }

  const stream = createStreamSession(parsed);

//   console.log(stream.getQualities());
  const video = stream.selectQuality("1920x1080");

//   console.log(video);
  const audio = stream.getAudioForVariant(video);

//   console.log(audio);
  const best = stream.getBestQuality();

//   console.log(best);
  const lowest = stream.getLowestQuality();

//   console.log(lowest);

  return { finalBlob, nameforblob };
}
// const v = async () => {
// return await createDownloader(
//   "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8",
//   "1920x1080",
//   true,
//   "varad",
// );
// }

// console.log( await v());
export async function getFinalBlob(key) {
  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("videoDB", 1);

      request.onupgradeneeded = () => {
        const db = request.result;

        db.createObjectStore("chunks");
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = reject;
    });
  }
  const db = await openDB();
  const data = await getChunk(db, key);
  function getChunk(db, key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("chunks");

      const store = tx.objectStore("chunks");

      const req = store.get(key);

      req.onsuccess = () => resolve(req.result);

      req.onerror = reject;
    });
  }
  return data
}
