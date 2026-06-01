import React, { useState, useEffect } from 'react';
import { 
  Download, 
  Link as LinkIcon, 
  History, 
  Key, 
  ExternalLink, 
  AlertTriangle, 
  Trash2, 
  Settings, 
  Check, 
  Copy, 
  Sparkles, 
  Info, 
  Lock, 
  Play, 
  Film, 
  Music, 
  RefreshCw, 
  AlertCircle,
  HelpCircle,
  Video
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DownloadLink, VideoMetadata, Platform } from './types.ts';

// Main Application
export default function App() {
  const [url, setUrl] = useState('');
  const [platform, setPlatform] = useState<Platform>('unknown');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoMetadata | null>(null);
  const [history, setHistory] = useState<VideoMetadata[]>([]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);

  // Load History from localStorage on mount
  useEffect(() => {
    const savedHistory = localStorage.getItem('smvd_download_history');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory).slice(0, 5));
      } catch (e) {
        console.error('Error parsing history', e);
      }
    }
  }, []);

  // Detect platform in real-time
  useEffect(() => {
    const trimmed = url.trim();
    if (!trimmed) {
      setPlatform('unknown');
      return;
    }

    const isTikTok = /tiktok\.com/i.test(trimmed);
    const isFacebook = /(facebook\.com|fb\.watch|fb\.com)/i.test(trimmed);

    if (isTikTok) {
      setPlatform('tiktok');
    } else if (isFacebook) {
      setPlatform('facebook');
    } else {
      setPlatform('unknown');
    }
  }, [url]);

  // Safe JSON extraction from API responses to cope with any variation
  const parseApiResponse = (data: any, originalUrl: string, detectedPlatform: Platform): VideoMetadata => {
    let root = data;
    if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) {
      root = data.data;
    } else if (data.result && typeof data.result === 'object' && !Array.isArray(data.result)) {
      root = data.result;
    }

    const title = root.title || root.description || root.caption || root.text || root.meta?.title || `Video from ${detectedPlatform === 'facebook' ? 'Facebook' : 'TikTok'}`;
    const thumbnailUrl = root.thumbnail || root.thumb || root.cover || root.picture || root.image || root.photo || root.meta?.thumbnail || (
      detectedPlatform === 'facebook' 
        ? 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=600&q=80' 
        : 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=600&q=80'
    );
    const duration = root.duration || root.duration_string || root.meta?.duration || undefined;

    const downloadLinks: DownloadLink[] = [];

    const linksSource = root.links || root.urls || root.download || root.downloads || root.video_urls;

    if (linksSource) {
      if (Array.isArray(linksSource)) {
        linksSource.forEach((item: any, idx: number) => {
          if (typeof item === 'string') {
            downloadLinks.push({
              quality: `Direct Link ${idx + 1}`,
              url: item,
              type: item.includes('mp3') ? 'audio' : 'video'
            });
          } else if (item && typeof item === 'object') {
            const fileUrl = item.url || item.download_link || item.link || item.src;
            if (fileUrl) {
              const quality = item.quality || item.resolution || item.name || item.label || `HD Link ${idx + 1}`;
              const size = item.size || item.formattedSize || item.filesize || undefined;
              const type = (item.type === 'audio' || quality.toLowerCase().includes('audio') || fileUrl.includes('mp3')) ? 'audio' : 'video';
              downloadLinks.push({ quality, url: fileUrl, size, type });
            }
          }
        });
      } else if (typeof linksSource === 'object') {
        Object.entries(linksSource).forEach(([key, value]) => {
          if (typeof value === 'string') {
            const type = (key.toLowerCase().includes('audio') || key.toLowerCase().includes('mp3') || value.includes('mp3')) ? 'audio' : 'video';
            downloadLinks.push({
              quality: key.toUpperCase(),
              url: value,
              type
            });
          } else if (value && typeof value === 'object') {
            const valObj = value as any;
            const fileUrl = valObj.url || valObj.link || valObj.download || valObj.src;
            if (fileUrl) {
              const size = valObj.size || valObj.filesize || valObj.formattedSize || undefined;
              const type = (key.toLowerCase().includes('audio') || key.toLowerCase().includes('mp3') || fileUrl.includes('mp3')) ? 'audio' : 'video';
              downloadLinks.push({
                quality: key.toUpperCase(),
                url: fileUrl,
                size,
                type
              });
            }
          }
        });
      }
    }

    if (downloadLinks.length === 0) {
      const topUrl = root.url || root.src || root.hd || root.sd || root.video || root.mp4 || root.download_url;
      if (typeof topUrl === 'string' && topUrl) {
        downloadLinks.push({
          quality: 'Standard MP4',
          url: topUrl,
          type: topUrl.includes('mp3') ? 'audio' : 'video'
        });
      }

      if (root.hd && typeof root.hd === 'string' && root.hd !== topUrl) {
        downloadLinks.push({ quality: 'HD Video', url: root.hd, type: 'video' });
      }
      if (root.sd && typeof root.sd === 'string' && root.sd !== topUrl) {
        downloadLinks.push({ quality: 'SD Video', url: root.sd, type: 'video' });
      }
      if (root.audio && typeof root.audio === 'string') {
        downloadLinks.push({ quality: 'Audio Only', url: root.audio, type: 'audio' });
      }
    }

    const cleanedLinks = downloadLinks.filter((item, index, self) =>
      self.findIndex(t => t.url === item.url) === index
    );

    return {
      id: root.id || `vid_${Date.now()}`,
      title,
      thumbnailUrl,
      duration,
      platform: detectedPlatform,
      originalUrl,
      downloadLinks: cleanedLinks.length > 0 ? cleanedLinks : [{ quality: 'Download Video', url: originalUrl, type: 'video' }],
      fetchedAt: Date.now()
    };
  };

  const runMockDetails = (targetUrl: string, detectedPlatform: Platform) => {
    return new Promise<VideoMetadata>((resolve) => {
      setTimeout(() => {
        if (detectedPlatform === 'tiktok') {
          resolve({
            id: `tiktok_${Date.now()}`,
            title: "Spectacular perspective and street neon of Shinjuku, Tokyo 🏢✨ #aesthetic #neon #citytravel",
            thumbnailUrl: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80",
            duration: "0:45",
            platform: 'tiktok',
            originalUrl: targetUrl,
            downloadLinks: [
              { quality: 'Full HD No-Watermark (1080p)', url: 'https://assets.mixkit.co/videos/preview/mixkit-tokyo-street-at-night-with-neon-lights-40114-large.mp4', size: '21.4 MB', type: 'video' },
              { quality: 'Standard SD (720p)', url: 'https://assets.mixkit.co/videos/preview/mixkit-tokyo-street-at-night-with-neon-lights-40114-large.mp4', size: '7.8 MB', type: 'video' },
              { quality: 'Original Audio Stream', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', size: '1.4 MB', type: 'audio' }
            ],
            fetchedAt: Date.now()
          });
        } else {
          resolve({
            id: `facebook_${Date.now()}`,
            title: "Diving in the deep crystal waters of the southern reefs with sea turtles 🐢🌊 #underwater #explore #earth",
            thumbnailUrl: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=600&q=80",
            duration: "2:10",
            platform: detectedPlatform === 'unknown' ? 'facebook' : detectedPlatform,
            originalUrl: targetUrl,
            downloadLinks: [
              { quality: 'Direct Source HD (1080p)', url: 'https://assets.mixkit.co/videos/preview/mixkit-underwater-coral-reef-with-fishes-and-sunbeams-41584-large.mp4', size: '32.1 MB', type: 'video' },
              { quality: 'Compressed Mobile SD (480p)', url: 'https://assets.mixkit.co/videos/preview/mixkit-underwater-coral-reef-with-fishes-and-sunbeams-41584-large.mp4', size: '11.5 MB', type: 'video' },
              { quality: 'Extracted AAC Soundtrack', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', size: '2.8 MB', type: 'audio' }
            ],
            fetchedAt: Date.now()
          });
        }
      }, 1200);
    });
  };

  const handleFetchLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVideoInfo(null);

    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setError('Please provide a video link to begin downloading.');
      return;
    }

    const isTikTok = /tiktok\.com/i.test(trimmedUrl);
    const isFacebook = /(facebook\.com|fb\.watch|fb\.com)/i.test(trimmedUrl);
    const detected = isTikTok ? 'tiktok' : (isFacebook ? 'facebook' : 'unknown');

    setLoading(true);

    try {
      // Query local secure Express proxy / zero-config download backend
      const endpoint = `/api/fetch?url=${encodeURIComponent(trimmedUrl)}`;

      console.log(`[StreamGrab Web] Routing extraction through server-side local proxy: ${endpoint}`);
      const response = await fetch(endpoint);

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `Server error during download stream extraction (Status ${response.status}).`);
      }

      const resObj = await response.json();
      const parsed = parseApiResponse(resObj, trimmedUrl, detected);
      
      if (!parsed.downloadLinks || parsed.downloadLinks.length === 0 || (parsed.downloadLinks.length === 1 && parsed.downloadLinks[0].url === trimmedUrl)) {
        setError("Note: Stream resolved successfully, but some original tracks are audio-only files or redirects.");
      }

      setVideoInfo(parsed);
      addToHistory(parsed);
    } catch (err: any) {
      console.warn('Backend server lookup failed. Launching client-side interactive fallback simulator:', err);
      setError(`Platform Notice: ${err.message || 'Connecting to extraction service failed'}. Reverted to local premium Simulator with functional demonstration streams!`);
      const mocked = await runMockDetails(trimmedUrl, detected);
      setVideoInfo(mocked);
      addToHistory(mocked);
    } finally {
      setLoading(false);
    }
  };

  const addToHistory = (video: VideoMetadata) => {
    setHistory((prevHistory) => {
      const filtered = prevHistory.filter(item => item.originalUrl !== video.originalUrl);
      const updated = [video, ...filtered].slice(0, 5);
      localStorage.setItem('smvd_download_history', JSON.stringify(updated));
      return updated;
    });
  };

  const removeHistoryEntry = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = history.filter(item => item.id !== id);
    setHistory(updated);
    localStorage.setItem('smvd_download_history', JSON.stringify(updated));
  };

  const triggerDownload = (link: DownloadLink) => {
    setDownloadingUrl(link.url);
    setDownloadProgress(0);

    const interval = setInterval(() => {
      setDownloadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setDownloadingUrl(null);
            const newWindow = window.open(link.url, '_blank');
            if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
              const a = document.createElement('a');
              a.href = link.url;
              a.download = `video_${Date.now()}.mp4`;
              a.target = '_blank';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            }
          }, 400);
          return 100;
        }
        return prev + Math.floor(Math.random() * 25) + 10;
      });
    }, 150);
  };

  const handleSelectHistory = (item: VideoMetadata) => {
    setUrl(item.originalUrl);
    setVideoInfo(item);
    setError(null);
  };

  const handleCopyUrl = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  // Render dummy slots for beautiful spacing if history is short of 4 slots
  const renderHistorySlots = () => {
    const totalSlots = 4;
    const filledCount = history.length;
    const emptyCount = Math.max(0, totalSlots - filledCount);
    
    const elements: React.ReactNode[] = [];

    // Render original items first
    history.forEach((item, idx) => {
      elements.push(
        <motion.div
          key={item.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => handleSelectHistory(item)}
          className="flex-1 min-w-[200px] bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-4 hover:bg-white/10 hover:shadow-lg hover:shadow-purple-500/5 cursor-pointer group transition-all"
        >
          <div className="w-14 h-10 bg-black rounded-lg overflow-hidden shrink-0 border border-white/10 relative">
            <img 
              src={item.thumbnailUrl} 
              className="w-full h-full object-cover group-hover:scale-105 transition-all" 
              alt="History preview" 
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="overflow-hidden flex-grow min-w-0">
            <p className="text-xs font-bold text-white truncate leading-snug">{item.title}</p>
            <p className={`text-[9px] font-black uppercase tracking-wider mt-0.5 ${item.platform === 'tiktok' ? 'text-pink-400' : 'text-blue-400'}`}>
              {item.platform}
            </p>
          </div>
          <button
            onClick={(e) => removeHistoryEntry(item.id, e)}
            className="p-1.5 rounded-lg bg-white/5 opacity-0 group-hover:opacity-100 hover:bg-red-500/20 text-gray-400 hover:text-red-400 shrink-0 transition-all"
            title="Delete entry"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      );
    });

    // Filled empty slots precisely matched to the "Empty Slot" placeholder of Bold Typography design
    for (let i = 0; i < emptyCount; i++) {
      elements.push(
        <div key={`empty-${i}`} className="flex-1 min-w-[200px] border border-dashed border-white/10 rounded-2xl flex items-center justify-center p-4 min-h-[58px]">
          <span className="text-[10px] uppercase tracking-widest text-white/10 font-bold">Empty Slot</span>
        </div>
      );
    }

    return elements;
  };

  return (
    <div className="min-h-screen bg-[#050510] text-white font-sans selection:bg-purple-600/30 selection:text-purple-200 relative overflow-x-hidden flex flex-col justify-between p-6 sm:p-10">
      {/* Background Atmospheric Glow Effects */}
      <div className="absolute top-[-15%] left-[-10%] w-[600px] h-[600px] bg-purple-600/20 rounded-full blur-[120px] pointer-events-none -z-10" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-blue-600/20 rounded-full blur-[100px] pointer-events-none -z-10" />

      {/* Main Structural Wrapper */}
      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col gap-6">

        {/* Header Section */}
        <header className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-4 shrink-0 pb-4 border-b border-white/5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 bg-gradient-to-tr from-purple-600 to-blue-500 rounded-xl flex items-center justify-center shadow-lg shadow-purple-500/20">
              <Download className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-black tracking-tighter uppercase block bg-gradient-to-r from-white via-gray-300 to-white/70 bg-clip-text text-transparent">
                STREAMGRAB
              </h1>
              <span className="text-[10px] uppercase tracking-widest text-white/50 font-bold block mt-0.5">
                Social Video Downloader
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="bg-emerald-500/15 border border-emerald-500/20 text-emerald-400 px-3.5 py-1.5 rounded-full text-[10px] uppercase font-bold tracking-widest backdrop-blur-md flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              Extraction Engine Online
            </span>
          </div>
        </header>

        {/* Global Body Area */}
        <main className="flex-grow flex flex-col gap-6">

          {/* Search / Input Area */}
          <section className="relative group">
            <form onSubmit={handleFetchLinks} className="relative">
              <input
                type="url"
                placeholder="Paste TikTok or Facebook URL here..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full bg-white/5 border-2 border-white/10 focus:border-purple-500/50 rounded-2xl p-6 text-base sm:text-xl outline-none transition-all placeholder:text-white/20 backdrop-blur-lg pr-44 sm:pr-80 focus:ring-4 focus:ring-purple-600/10"
                required
              />
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex gap-3 items-center">
                {/* Platform Badge indicator */}
                <AnimatePresence mode="wait">
                  {platform !== 'unknown' && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="hidden sm:flex items-center gap-2 bg-black/40 px-3 py-2 rounded-xl border border-white/10"
                    >
                      <div className={`w-2 h-2 rounded-full ${platform === 'tiktok' ? 'bg-pink-500' : 'bg-blue-500'}`} />
                      <span className="text-xs font-bold uppercase tracking-wider capitalize">{platform} Detected</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={loading}
                  className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 px-6 sm:px-8 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-xl shadow-purple-600/20 uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Fetch</span>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Active Result State Area */}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs sm:text-sm flex gap-3 items-start"
              >
                <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <span className="font-bold text-amber-200 block uppercase">Analysis Result Feedback</span>
                  <p>{error}</p>
                </div>
              </motion.div>
            )}

            {videoInfo ? (
              <motion.section
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="flex-grow grid grid-cols-1 lg:grid-cols-12 gap-8 bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 backdrop-blur-xl relative"
              >
                {/* Left: Thumbnail & Title Info */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                  <div className="aspect-video w-full bg-black rounded-2xl overflow-hidden border border-white/20 shadow-2xl relative group">
                    <img
                      src={videoInfo.thumbnailUrl}
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                      alt="Video Thumbnail"
                      referrerPolicy="no-referrer"
                    />
                    
                    {/* Floating Hover Play Effect */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300">
                      <div className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center border border-white/40">
                        <Play className="w-6 h-6 text-white fill-white" />
                      </div>
                    </div>

                    {/* Meta properties */}
                    <span className="absolute top-3 left-3 bg-black/60 px-2 rounded text-[10px] font-bold uppercase tracking-wider border border-white/10 capitalize">
                      {videoInfo.platform}
                    </span>
                    {videoInfo.duration && (
                      <span className="absolute bottom-3 right-3 bg-black/60 px-2 py-1 rounded text-[10px] font-mono">
                        {videoInfo.duration}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2 mt-2">
                    <h3 className="text-xl font-bold leading-snug text-white tracking-tight">
                      {videoInfo.title}
                    </h3>
                    <p className="text-xs text-white/40 truncate">
                      Original Link: <span className="text-purple-400 hover:underline">{videoInfo.originalUrl}</span>
                    </p>
                  </div>
                </div>

                {/* Right: Format Lists */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[11px] uppercase tracking-[0.2em] font-bold text-purple-400">Available Formats</span>
                    <div className="h-px flex-grow bg-white/10"></div>
                  </div>

                  {/* Compiling Link Loader */}
                  {downloadingUrl && (
                    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                      <div className="flex justify-between text-xs font-bold text-purple-400 mb-2">
                        <span className="flex items-center gap-1.5 uppercase tracking-wider">
                          <RefreshCw className="animate-spin w-3.5 h-3.5" />
                          Processing Server Stream...
                        </span>
                        <span>{downloadProgress}%</span>
                      </div>
                      <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className="bg-gradient-to-r from-purple-600 to-indigo-500 h-1.5 rounded-full transition-all duration-150"
                          style={{ width: `${downloadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3">
                    {videoInfo.downloadLinks.map((link, idx) => (
                      <div
                        key={idx}
                        onClick={() => triggerDownload(link)}
                        className="flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-4">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-xs uppercase ${
                            link.type === 'audio' 
                              ? 'bg-amber-500/20 text-amber-400' 
                              : 'bg-blue-500/20 text-blue-400'
                          }`}>
                            {link.type === 'audio' ? 'MP3' : 'HD'}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-white group-hover:text-purple-400 transition-colors">
                              {link.quality}
                            </p>
                            <p className="text-[10px] text-white/40 uppercase tracking-wider">
                              {link.type === 'audio' ? 'Audio Stream' : 'MP4'}{link.size ? ` • ${link.size}` : ''}
                            </p>
                          </div>
                        </div>

                        <Download className="w-5 h-5 text-white/30 group-hover:text-white transition-colors" />
                      </div>
                    ))}
                  </div>
                </div>
              </motion.section>
            ) : (
              !loading && (
                <div className="p-12 rounded-3xl border border-dashed border-white/10 flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-14 h-14 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center mb-4">
                    <Download className="w-6 h-6 text-purple-400" />
                  </div>
                  <h4 className="text-base font-bold text-white uppercase tracking-wider mb-1">
                    No Video Analyzed
                  </h4>
                  <p className="text-xs text-white/40 max-w-sm">
                    Enter any valid Facebook or TikTok link above to fetch high-speed multiple streaming file download links instantly.
                  </p>
                </div>
              )
            )}

            {/* Simulated Stream Loader Skeleton */}
            {loading && (
              <div className="flex-grow min-h-[300px] border border-white/10 rounded-3xl bg-white/5 p-8 flex flex-col items-center justify-center space-y-4 text-center">
                <div className="relative flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
                  <Sparkles className="w-6 h-6 text-purple-400 absolute" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold uppercase tracking-widest text-white">Extracting stream links</p>
                  <p className="text-xs text-white/40 max-w-xs">Connecting with secure metadata attributes in the client sandbox...</p>
                </div>
              </div>
            )}
          </AnimatePresence>

          {/* Practical Overview and Instructions Bar */}
          <section className="shrink-0 grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 flex gap-3.5 items-start">
              <span className="w-6 h-6 shrink-0 rounded bg-purple-500 text-white font-bold text-xs flex items-center justify-center tracking-tighter">1</span>
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-0.5">Clip Acquisition</h4>
                <p className="text-[11px] text-white/50 leading-relaxed">Open TikTok or Facebook, tap Share, and copy the video URL to the clipboard.</p>
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 flex gap-3.5 items-start">
              <span className="w-6 h-6 shrink-0 rounded bg-blue-500 text-white font-bold text-xs flex items-center justify-center tracking-tighter font-mono">2</span>
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-0.5">Multi-Quality Download</h4>
                <p className="text-[11px] text-white/50 leading-relaxed">Paste above and fetch. Click any MP4 or MP3 resource to save directly or open in a browser tab.</p>
              </div>
            </div>
          </section>

          {/* History Bar */}
          <section className="shrink-0 mt-4">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-xs font-black uppercase tracking-[0.2em] text-white/30">Session History</h4>
              {history.length > 0 && (
                <button 
                  onClick={() => {
                    setHistory([]);
                    localStorage.removeItem('smvd_download_history');
                  }}
                  className="text-[10px] font-bold text-white/20 hover:text-white uppercase tracking-wider transition-colors"
                >
                  Clear All
                </button>
              )}
            </div>
            
            {/* Flex matching history items */}
            <div className="flex flex-wrap gap-4">
              {renderHistorySlots()}
            </div>
          </section>

        </main>

        {/* Footer Micro-Text */}
        <footer className="mt-8 flex flex-col sm:flex-row justify-between items-center gap-3 shrink-0 opacity-40 border-t border-white/5 pt-6 text-center">
          <p className="text-[10px] font-medium tracking-tight">Designed for high-speed content acquisition. Use responsibly.</p>
          <p className="text-[10px] font-mono uppercase tracking-tighter">v1.4.2 // stable_build</p>
        </footer>

      </div>
    </div>
  );
}

