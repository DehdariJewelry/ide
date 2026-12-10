import React, { useEffect, useRef, useState } from 'react';
import {
  Globe,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { MediaAttachment } from '../types/idea';
import { formatDateTimeLabel, formatDuration } from '../utils/persian';
import { transcribeAudioWithServerAI } from '../services/classifier';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechLangMode = 'auto' | 'fa' | 'en';

interface VoiceRecorderProps {
  existingAudio: MediaAttachment | null;
  transcript: string;
  onTranscriptChange: (value: string) => void;
  onAudioCaptured: (blob: Blob, durationMs: number) => Promise<void>;
  onDeleteAudio: (attachmentId: string) => Promise<void>;
  isOnline: boolean;
  autoStart?: boolean;
}

type RecordState = 'idle' | 'recording' | 'paused';

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  existingAudio,
  transcript,
  onTranscriptChange,
  onAudioCaptured,
  onDeleteAudio,
  isOnline,
  autoStart = false,
}) => {
  const [recordState, setRecordState] = useState<RecordState>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [interimText, setInterimText] = useState('');
  const [speechLang, setSpeechLang] = useState<SpeechLangMode>('auto');
  const [autoTranscribeOnStop, setAutoTranscribeOnStop] = useState(true);
  const [isTranscribingAI, setIsTranscribingAI] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playCurrentMs, setPlayCurrentMs] = useState(0);
  const [playDurationMs, setPlayDurationMs] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldListenRef = useRef(false);
  const transcriptRef = useRef(transcript);
  const speechLangRef = useRef<SpeechLangMode>(speechLang);
  const autoTranscribeRef = useRef<boolean>(autoTranscribeOnStop);
  const isOnlineRef = useRef<boolean>(isOnline);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    speechLangRef.current = speechLang;
  }, [speechLang]);

  useEffect(() => {
    autoTranscribeRef.current = autoTranscribeOnStop;
  }, [autoTranscribeOnStop]);

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    if (!existingAudio) {
      setAudioUrl(null);
      setIsPlaying(false);
      setPlayCurrentMs(0);
      setPlayDurationMs(0);
      return;
    }
    const url = URL.createObjectURL(existingAudio.blob);
    setAudioUrl(url);
    setPlayDurationMs(existingAudio.durationMs ?? 0);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [existingAudio]);

  useEffect(() => {
    if (autoStart && !existingAudio && recordState === 'idle') {
      void startRecording();
    }
    return () => {
      cleanupRecordingResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopSpeechRecognition = () => {
    shouldListenRef.current = false;
    if (speechRef.current) {
      try {
        speechRef.current.onend = null;
        speechRef.current.stop();
      } catch {
        // ignore
      }
      speechRef.current = null;
    }
    setInterimText('');
  };

  const cleanupRecordingResources = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (animFrameRef.current) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    stopSpeechRecognition();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const drawWaveform = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      animFrameRef.current = window.requestAnimationFrame(render);
      analyser.getByteFrequencyData(dataArray);
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);

      const barCount = 32;
      const step = Math.max(1, Math.floor(bufferLength / barCount));
      const barWidth = Math.max(4, (width - (barCount - 1) * 5) / barCount);

      for (let i = 0; i < barCount; i++) {
        const val = dataArray[i * step] ?? 0;
        const barHeight = Math.max(4, (val / 255) * (height - 8));
        const x = i * (barWidth + 5);
        const y = (height - barHeight) / 2;
        ctx.fillStyle = '#E11D48';
        ctx.fillRect(x, y, barWidth, barHeight);
      }
    };
    render();
  };

  const startSpeechRecognition = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) return;

    shouldListenRef.current = true;

    const launch = () => {
      if (!shouldListenRef.current) return;
      try {
        const recognition = new RecognitionCtor();
        recognition.lang = speechLangRef.current === 'en' ? 'en-US' : 'fa-IR';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event) => {
          let finalAdd = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalAdd += res[0].transcript + ' ';
            } else {
              interim += res[0].transcript;
            }
          }
          setInterimText(interim);
          if (finalAdd.trim()) {
            const prev = transcriptRef.current.trim();
            const next = prev ? `${prev} ${finalAdd.trim()}` : finalAdd.trim();
            transcriptRef.current = next;
            onTranscriptChange(next);
          }
        };

        recognition.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            shouldListenRef.current = false;
          }
          setInterimText('');
        };

        recognition.onend = () => {
          setInterimText('');
          if (shouldListenRef.current) {
            window.setTimeout(launch, 150);
          }
        };

        recognition.start();
        speechRef.current = recognition;
      } catch {
        // ignore
      }
    };

    launch();
  };

  const runAITranscription = async (blob: Blob, lang: SpeechLangMode) => {
    setErrorMsg(null);
    setIsTranscribingAI(true);
    try {
      const text = await transcribeAudioWithServerAI(blob, lang);
      if (text) {
        transcriptRef.current = text;
        onTranscriptChange(text);
      } else if (!transcriptRef.current.trim()) {
        setErrorMsg('گفتار واضحی در فایل صوتی تشخیص داده نشد. لطفاً نزدیک‌تر به میکروفون صحبت کنید.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تبدیل صدا به متن');
    } finally {
      setIsTranscribingAI(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setConfirmDelete(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('مرورگر شما از ضبط صدا پشتیبانی نمی‌کند.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        audioCtxRef.current = audioCtx;
        analyserRef.current = analyser;
      } catch {
        // optional
      }

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const totalDuration = accumulatedMsRef.current;
        const finalBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        cleanupRecordingResources();
        setRecordState('idle');
        if (finalBlob.size > 0) {
          await onAudioCaptured(finalBlob, totalDuration);
          if (isOnlineRef.current && autoTranscribeRef.current) {
            await runAITranscription(finalBlob, speechLangRef.current);
          }
        }
      };

      mediaRecorderRef.current = recorder;
      accumulatedMsRef.current = 0;
      startTimeRef.current = Date.now();
      setElapsedMs(0);

      recorder.start();
      setRecordState('recording');

      timerRef.current = window.setInterval(() => {
        setElapsedMs(accumulatedMsRef.current + (Date.now() - startTimeRef.current));
      }, 200);

      drawWaveform();
      if (!isOnlineRef.current || !autoTranscribeRef.current) {
        startSpeechRecognition();
      }
    } catch {
      setErrorMsg('دسترسی به میکروفون داده نشد. لطفاً مجوز میکروفون را در مرورگر فعال کنید.');
      cleanupRecordingResources();
      setRecordState('idle');
    }
  };

  const pauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    rec.pause();
    accumulatedMsRef.current += Date.now() - startTimeRef.current;
    setElapsedMs(accumulatedMsRef.current);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopSpeechRecognition();
    setRecordState('paused');
  };

  const resumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'paused') return;
    rec.resume();
    startTimeRef.current = Date.now();
    timerRef.current = window.setInterval(() => {
      setElapsedMs(accumulatedMsRef.current + (Date.now() - startTimeRef.current));
    }, 200);
    if (!isOnlineRef.current || !autoTranscribeRef.current) {
      startSpeechRecognition();
    }
    setRecordState('recording');
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (recordState === 'recording') {
      accumulatedMsRef.current += Date.now() - startTimeRef.current;
    }
    if (rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const togglePlayback = () => {
    const el = audioElemRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      void el.play();
      setIsPlaying(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Language & Auto-Transcribe Controls */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800/60">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Globe className="h-3.5 w-3.5 text-[#0F5266] dark:text-cyan-400" />
            زبان تشخیص گفتار:
          </span>
          <div className="grid grid-cols-3 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                { id: 'auto', label: 'خودکار' },
                { id: 'fa', label: 'فارسی' },
                { id: 'en', label: 'English' },
              ] as Array<{ id: SpeechLangMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={recordState !== 'idle'}
                onClick={() => setSpeechLang(opt.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                  speechLang === opt.id
                    ? 'bg-[#0F5266] font-semibold text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex min-h-[34px] cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={autoTranscribeOnStop}
            onChange={(e) => setAutoTranscribeOnStop(e.target.checked)}
            className="h-4 w-4 accent-[#0F5266]"
          />
          تبدیل خودکار صدا به متن پس از پایان ضبط
        </label>
      </div>

      {/* Audio Studio Card */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-700 dark:bg-slate-800/40">
        {recordState === 'idle' && !existingAudio && (
          <div className="flex flex-col items-center justify-center py-4 text-center">
            <button
              type="button"
              onClick={startRecording}
              className="flex h-22 w-22 items-center justify-center rounded-full bg-rose-600 text-white shadow-md transition-transform duration-150 hover:scale-105 hover:bg-rose-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600"
              aria-label="شروع ضبط صدا"
            >
              <Mic className="h-9 w-9" />
            </button>
            <p className="mt-4 text-sm font-bold text-slate-900 dark:text-white">
              برای شروع ضبط صدا ضربه بزنید
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              پشتیبانی از فارسی و انگلیسی · ذخیره آفلاین در دستگاه
            </p>
          </div>
        )}

        {recordState !== 'idle' && (
          <div className="flex flex-col items-center space-y-4 py-2">
            <div className="flex items-center gap-4">
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                {recordState === 'recording' ? 'در حال ضبط' : 'متوقف شده'}
              </span>
              <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formatDuration(elapsedMs)}
              </span>
            </div>

            <canvas
              ref={canvasRef}
              width={420}
              height={56}
              className="h-14 w-full max-w-md rounded-xl border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-900"
            />

            {interimText && (
              <p
                dir="auto"
                className="max-w-md text-center text-xs text-slate-600 dark:text-slate-300"
              >
                {interimText}
              </p>
            )}

            <div className="grid w-full max-w-sm grid-cols-2 gap-2.5 pt-1">
              {recordState === 'recording' ? (
                <button
                  type="button"
                  onClick={pauseRecording}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Pause className="h-4 w-4" />
                  توقف موقت
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resumeRecording}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Play className="h-4 w-4" />
                  ادامه ضبط
                </button>
              )}

              <button
                type="button"
                onClick={stopRecording}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Square className="h-4 w-4 fill-current" />
                پایان و ذخیره
              </button>
            </div>
          </div>
        )}

        {recordState === 'idle' && existingAudio && audioUrl && (
          <div className="space-y-4">
            <audio
              ref={audioElemRef}
              src={audioUrl}
              onTimeUpdate={() => {
                if (audioElemRef.current) {
                  setPlayCurrentMs(audioElemRef.current.currentTime * 1000);
                }
              }}
              onLoadedMetadata={() => {
                if (audioElemRef.current) {
                  const d = audioElemRef.current.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setPlayDurationMs(d * 1000);
                  }
                }
              }}
              onEnded={() => {
                setIsPlaying(false);
                setPlayCurrentMs(0);
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlayback}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white shadow-sm transition-transform hover:bg-rose-700 active:scale-95"
                  aria-label={isPlaying ? 'توقف پخش' : 'پخش صدا'}
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-[-1px]" />
                  )}
                </button>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <Volume2 className="h-4 w-4 text-rose-600" />
                    <span>فایل صوتی ضبط‌شده</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {formatDateTimeLabel(existingAudio.createdAt)} ·{' '}
                    {formatDuration(playDurationMs || existingAudio.durationMs || 0)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    حذف و ضبط مجدد
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteAudio(existingAudio.id);
                        setConfirmDelete(false);
                        void startRecording();
                      }}
                      className="flex min-h-[36px] items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      تایید ضبط جدید
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[36px] rounded-xl px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                    >
                      انصراف
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                {formatDuration(playCurrentMs)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(100, playDurationMs || 100)}
                value={Math.min(playCurrentMs, playDurationMs || 100)}
                onChange={(e) => {
                  const nextMs = Number(e.target.value);
                  setPlayCurrentMs(nextMs);
                  if (audioElemRef.current) {
                    audioElemRef.current.currentTime = nextMs / 1000;
                  }
                }}
                className="h-1.5 w-full cursor-pointer accent-rose-600"
                aria-label="جلو و عقب بردن فایل صوتی"
              />
              <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                {formatDuration(playDurationMs || existingAudio.durationMs || 0)}
              </span>
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Transcript Editor */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="voice-transcript"
            className="text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            متن استخراج‌شده از صدا (قابل ویرایش)
          </label>

          {existingAudio && (
            <button
              type="button"
              disabled={!isOnline || isTranscribingAI}
              onClick={() => void runAITranscription(existingAudio.blob, speechLang)}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#0F5266]/40 bg-[#0F5266]/5 px-3 py-1.5 text-xs font-semibold text-[#0F5266] transition-colors hover:bg-[#0F5266]/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cyan-500/40 dark:bg-cyan-950/40 dark:text-cyan-400"
            >
              <Sparkles className={`h-3.5 w-3.5 ${isTranscribingAI ? 'animate-spin' : ''}`} />
              {isTranscribingAI
                ? 'در حال تبدیل دقیق صدا به متن...'
                : isOnline
                  ? 'تبدیل دقیق با هوش مصنوعی'
                  : 'تبدیل AI (نیازمند اینترنت)'}
            </button>
          )}
        </div>

        {isTranscribingAI && (
          <div className="rounded-xl border border-[#0F5266]/20 bg-[#0F5266]/5 px-3.5 py-2 text-xs font-medium text-[#0F5266] dark:border-cyan-500/30 dark:bg-cyan-950/40 dark:text-cyan-300">
            در حال بهینه‌سازی صدا و استخراج متن فارسی و انگلیسی...
          </div>
        )}

        <textarea
          id="voice-transcript"
          dir="auto"
          rows={5}
          value={transcript}
          onChange={(e) => onTranscriptChange(e.target.value)}
          placeholder="پس از پایان ضبط، گفتار فارسی یا انگلیسی شما به‌طور خودکار اینجا تبدیل می‌شود و می‌توانید آن را ویرایش کنید..."
          className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:border-[#0F5266] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </div>
    </div>
  );
};
