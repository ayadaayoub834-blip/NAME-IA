type SubtitleCue = {
  start: number;
  end: number;
  text: string;
};

type MuxRequest = {
  source: Blob;
  audio: Blob | null;
  srt: string | null;
  burnSubtitles: boolean;
};

export type MuxResult = {
  blob: Blob;
  extension: "mp4" | "webm";
};

function parseTime(value: string): number {
  const match = value.trim().match(/^(\d+):(\d{2}):(\d{2}),(\d{3})$/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
}

function parseSrt(srt: string | null): SubtitleCue[] {
  if (!srt) return [];
  return srt.split(/\n\s*\n/).flatMap((block): SubtitleCue[] => {
    const lines = block.trim().split("\n");
    const timing = lines.find((line) => line.includes(" --> "));
    if (!timing) return [];
    const [start, end] = timing.split(" --> ");
    if (!start || !end) return [];
    const text = lines.slice(lines.indexOf(timing) + 1).join(" ").trim();
    return text ? [{ start: parseTime(start), end: parseTime(end), text }] : [];
  });
}

function chooseMimeType(): { mimeType: string; extension: "mp4" | "webm" } {
  const candidates: Array<{ mimeType: string; extension: "mp4" | "webm" }> = [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
  ];
  return candidates.find(({ mimeType }) => MediaRecorder.isTypeSupported(mimeType)) ?? { mimeType: "video/webm", extension: "webm" };
}

export async function muxDubbedVideo({ source, audio, srt, burnSubtitles }: MuxRequest): Promise<MuxResult> {
  if (typeof MediaRecorder === "undefined") throw new Error("Video assembly is not supported in this browser.");
  const videoUrl = URL.createObjectURL(source);
  const audioUrl = audio ? URL.createObjectURL(audio) : null;
  const video = document.createElement("video");
  video.preload = "auto";
  video.playsInline = true;
  video.muted = true;
  video.src = videoUrl;

  const audioContext = audio ? new AudioContext() : null;
  const destination = audioContext?.createMediaStreamDestination() ?? null;
  let decodedAudio: AudioBuffer | null = null;
  try {
    if (audio && audioUrl && audioContext && destination) decodedAudio = await audioContext.decodeAudioData(await (await fetch(audioUrl)).arrayBuffer());
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("The uploaded video could not be prepared."));
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error("The uploaded file does not contain video.");

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const canvasContext = canvas.getContext("2d");
    if (!canvasContext) throw new Error("Video assembly is not supported in this browser.");
    const sourceCapture = (video as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream();
    const capture = burnSubtitles ? canvas.captureStream(30) : sourceCapture;
    const output = new MediaStream(capture.getVideoTracks());
    if (destination) destination.stream.getAudioTracks().forEach((track) => output.addTrack(track));
    else sourceCapture.getAudioTracks().forEach((track: MediaStreamTrack) => output.addTrack(track));
    const { mimeType, extension } = chooseMimeType();
    const recorder = new MediaRecorder(output, { mimeType });
    const chunks: Blob[] = [];
    const cues = parseSrt(srt);
    let frame = 0;
    const draw = () => {
      canvasContext.drawImage(video, 0, 0, canvas.width, canvas.height);
      const cue = cues.find(({ start, end }) => video.currentTime >= start && video.currentTime <= end);
      if (cue) {
        const padding = Math.max(16, canvas.width * 0.025);
        const fontSize = Math.max(22, Math.round(canvas.width * 0.035));
        canvasContext.font = `600 ${fontSize}px Arial, sans-serif`;
        canvasContext.textAlign = "center";
        canvasContext.textBaseline = "middle";
        const maxWidth = canvas.width - padding * 2;
        const words = cue.text.split(/\s+/);
        const lines: string[] = [];
        let line = "";
        for (const word of words) {
          const next = line ? `${line} ${word}` : word;
          if (canvasContext.measureText(next).width > maxWidth && line) {
            lines.push(line);
            line = word;
          } else {
            line = next;
          }
        }
        if (line) lines.push(line);
        const lineHeight = fontSize * 1.25;
        const blockHeight = lines.length * lineHeight + padding;
        canvasContext.fillStyle = "rgba(0, 0, 0, 0.68)";
        canvasContext.fillRect(padding, canvas.height - blockHeight - padding, canvas.width - padding * 2, blockHeight);
        canvasContext.fillStyle = "#ffffff";
        lines.forEach((text, index) => canvasContext.fillText(text, canvas.width / 2, canvas.height - blockHeight / 2 - (lines.length - 1) * lineHeight / 2 + index * lineHeight));
      }
      frame = requestAnimationFrame(draw);
    };

    const result = await new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error("The browser could not assemble the dubbed video."));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      video.onended = () => {
        cancelAnimationFrame(frame);
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.start(250);
      if (burnSubtitles) draw();
      void video.play().then(() => {
        if (audioContext && destination && decodedAudio) {
          const audioSource = audioContext.createBufferSource();
          audioSource.buffer = decodedAudio;
          audioSource.connect(destination);
          audioSource.start();
        }
      }).catch(() => reject(new Error("The browser could not play the uploaded video.")));
    });
    return { blob: result, extension };
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (audioContext) await audioContext.close();
    URL.revokeObjectURL(videoUrl);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }
}
