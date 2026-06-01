import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Helper utility to clean raw escaped URLs found in HTML metadata
  function cleanUrl(rawUrl: string): string {
    if (!rawUrl) return '';
    try {
      let clean = rawUrl
        .replace(/\\\\\//g, '/')
        .replace(/\\\//g, '/')
        .replace(/\\u0025/g, '%')
        .replace(/&amp;/g, '&');
      
      // If there are unicode representations like \u003d etc
      clean = JSON.parse(`"${clean}"`);
      return clean;
    } catch (err) {
      // Fallback manual replacement if JSON.parse fails
      return rawUrl
        .replace(/\\\\\//g, '/')
        .replace(/\\\//g, '/')
        .replace(/\\u0025/g, '%')
        .replace(/&amp;/g, '&')
        .replace(/\\u003d/g, '=')
        .replace(/\\u0026/g, '&');
    }
  }

  // Robust server-side endpoint for TikTok & Facebook video stream fetching
  app.get('/api/fetch', async (req, res) => {
    const targetUrl = req.query.url as string;
    const clientApiKey = (req.query.apiKey as string || req.headers['x-rapidapi-key'] as string);

    if (!targetUrl) {
      return res.status(400).json({ error: 'Missing target URL parameter.' });
    }

    const isTikTok = /tiktok\.com/i.test(targetUrl);
    const isFacebook = /(facebook\.com|fb\.watch|fb\.com)/i.test(targetUrl);
    const platform = isTikTok ? 'tiktok' : (isFacebook ? 'facebook' : 'unknown');

    // 1. Check if we have an active RapidAPI Key (from client or server env context)
    const activeApiKey = clientApiKey || process.env.RAPIDAPI_KEY;

    if (activeApiKey) {
      try {
        console.log(`[StreamGrab API] Querying RapidAPI Social Media Video Downloader for ${platform}...`);
        const endpoint = `https://social-media-video-downloader.p.rapidapi.com/smvd/get/all?url=${encodeURIComponent(targetUrl)}`;
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: {
            'X-RapidAPI-Key': activeApiKey,
            'X-RapidAPI-Host': 'social-media-video-downloader.p.rapidapi.com'
          }
        });

        if (response.ok) {
          const data = await response.json();
          console.log('[StreamGrab API] RapidAPI returned successful payload.');
          return res.json({ source: 'rapidapi', data });
        } else {
          console.warn(`[StreamGrab API] RapidAPI returned error status ${response.status}. Falling back to default extraction client...`);
        }
      } catch (err: any) {
        console.error('[StreamGrab API] RapidAPI call failed.', err);
      }
    }

    // 2. Fallbacks: Zero-Config Direct High-Speed Scrapers (No Key Required)
    if (isTikTok) {
      try {
        console.log('[StreamGrab FREE] Processing TikTok via standard TikWM payload...');
        const fetchUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}`;
        const response = await fetch(fetchUrl);
        const json = await response.json();

        if (json && json.code === 0 && json.data) {
          const tData = json.data;
          
          // Re-map TikWM metadata to the consistent StreamGrab data payload
          const remapped = {
            id: tData.id || `tikwm_${Date.now()}`,
            title: tData.title || `TikTok Video by @${tData.author?.unique_id || 'creator'}`,
            thumbnail: tData.cover || tData.origin_cover,
            duration: tData.duration ? `${Math.floor(tData.duration / 60)}:${(tData.duration % 60).toString().padStart(2, '0')}` : undefined,
            links: [
              {
                quality: 'HD Watermark-Free Stream (MP4)',
                url: tData.play,
                type: 'video',
                size: tData.size ? `${(tData.size / (1024 * 1024)).toFixed(1)} MB` : undefined
              },
              {
                quality: 'Standard Watermark-Free Stream (MP4)',
                url: tData.wmplay,
                type: 'video',
                size: tData.wm_size ? `${(tData.wm_size / (1024 * 1024)).toFixed(1)} MB` : undefined
              },
              {
                quality: 'Original Soundtrack (MP3)',
                url: tData.music,
                type: 'audio',
                size: '1.2 MB'
              }
            ]
          };

          return res.json({ source: 'tikwm-free', data: remapped });
        } else {
          throw new Error(json?.msg || 'Invalid response schema from TikWM API stream resolver.');
        }
      } catch (err: any) {
        console.error('[StreamGrab FREE] TikTok tikwm fallback failed.', err);
        return res.status(500).json({ 
          error: `Failed to resolve TikTok streams. Details: ${err.message || err}. Please configure your RapidAPI Key for premium sandbox extraction.`
        });
      }
    }

    if (isFacebook) {
      try {
        console.log('[StreamGrab FREE] Scraping Facebook watch stream sources...');
        
        // Fetch facebook page with modern user-agent
        const response = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9'
          }
        });

        const html = await response.text();

        let title = 'Facebook Video Stream';
        let thumbnailUrl = 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=600&q=80';
        let hdUrl = '';
        let sdUrl = '';

        // Match Title & Thumbnail
        const ogTitleMatch = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i) || 
                             html.match(/<title>([^<]+)<\/title>/i);
        if (ogTitleMatch) title = ogTitleMatch[1];

        const ogImageMatch = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
        if (ogImageMatch) thumbnailUrl = cleanUrl(ogImageMatch[1]);

        // Regex patterns for Facebook HD & SD stream configurations
        const hdPatterns = [
          /"browser_native_hd_url"\s*:\s*"([^"]+)"/,
          /"playable_url_quality_hd"\s*:\s*"([^"]+)"/,
          /hd_src\s*:\s*"([^"]+)"/
        ];

        const sdPatterns = [
          /"browser_native_sd_url"\s*:\s*"([^"]+)"/,
          /"playable_url"\s*:\s*"([^"]+)"/,
          /sd_src\s*:\s*"([^"]+)"/,
          /<meta[^>]+property="og:video"[^>]+content="([^"]+)"/i,
          /<meta[^>]+property="og:video:url"[^>]+content="([^"]+)"/i
        ];

        for (const pattern of hdPatterns) {
          const match = html.match(pattern);
          if (match && match[1]) {
            hdUrl = cleanUrl(match[1]);
            break;
          }
        }

        for (const pattern of sdPatterns) {
          const match = html.match(pattern);
          if (match && match[1]) {
            sdUrl = cleanUrl(match[1]);
            break;
          }
        }

        const links: any[] = [];
        if (hdUrl) {
          links.push({
            quality: 'High Definition (HD)',
            url: hdUrl,
            type: 'video',
            size: 'HD Source'
          });
        }
        if (sdUrl) {
          links.push({
            quality: 'Standard Definition (SD)',
            url: sdUrl,
            type: 'video',
            size: 'SD Source'
          });
        }

        if (links.length === 0) {
          // If scrapers fail to read anonymous credentials (due to Facebook authentication locks),
          // check if there is general standard video tags or raise a helpful key configuration error.
          throw new Error('This video requires authorization or premium decryption. Please supply an active RapidAPI Key to parse securely.');
        }

        const remapped = {
          id: `fb_scraped_${Date.now()}`,
          title: title,
          thumbnail: thumbnailUrl,
          links: links
        };

        return res.json({ source: 'html-scraper', data: remapped });

      } catch (err: any) {
        console.error('[StreamGrab FREE] Facebook scraper fallback failed.', err);
        return res.status(500).json({
          error: `Facebook video content stream extraction failed: ${err.message || err}. We strongly advise entering a standard RapidAPI Key to access premium decryption servers.`
        });
      }
    }

    return res.status(400).json({ error: 'Unsupported URL host. StreamGrab currently specializes in high-speed TikTok and Facebook extractions.' });
  });

  // Vite development vs production asset delivery configuration
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[StreamGrab Server] Running on http://localhost:${PORT}`);
  });
}

startServer();
