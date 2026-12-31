'use client';
import { useState } from 'react';
import { record, type Source } from '@/lib/reel';

type Props = { media: string; name: string; copy: any; brand: Source['brand'] };

/** Turns a post into a 9 second vertical video, in the browser. */
export default function Reel(props: Props) {
  const { media, name } = props;
  const [progress, setProgress] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string; ext: string; of: string } | null>(null);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(true);
  const make = async () => {
    setError(''); setVideo(null); setProgress(0);
    // Browsers only allow sound that starts from a click, so this is made before anything is awaited.
    const audio = sound && window.AudioContext ? new AudioContext() : null;
    try { setVideo({ ...(await record({ ...props, media: `/api/media/${media}`, brand: { ...props.brand, logo: props.brand.logo ? `/api/media/${props.brand.logo}` : undefined } }, audio, setProgress)), of: media }); }
    catch (e) { setError((e as Error).message); }
    void audio?.close();
    setProgress(null);
  };
  return (
    <div style={{ marginTop: 10 }}>
      <div className="row">
        <button type="button" disabled={progress !== null} onClick={make}>{progress === null ? 'Make 9s reel' : `Making reel ${Math.round(progress * 100)}%, keep this tab open`}</button>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', width: 'auto' }}><input type="checkbox" checked={sound} disabled={progress !== null} onChange={(e) => setSound(e.target.checked)} style={{ width: 'auto' }} />With beat</label>
      </div>
      {error && <div className="flag">{error}</div>}
      {video?.of === media && <>
        <video src={video.url} controls autoPlay muted loop playsInline style={{ width: '100%', maxWidth: 270, display: 'block', margin: '10px 0', borderRadius: 14 }} />
        <a className="btn" href={video.url} download={`${name}.${video.ext}`}>Download reel ({video.ext.toUpperCase()})</a>
      </>}
    </div>
  );
}
