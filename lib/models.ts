// Image models offered in Studio. Also imported by the browser, so keep this file free of server code.
export const IMAGE_MODELS = [
  { id: '', label: 'Auto (recommended)' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1' },
  { id: 'gemini-3-pro-image', label: 'Nano Banana Pro (premium, higher cost)' },
  { id: 'gemini-3.1-flash-image', label: 'Nano Banana 2' },
  { id: 'gemini-3.1-flash-lite-image', label: 'Nano Banana 2 Lite (fastest)' },
];
export const IMAGE_CHOICES = IMAGE_MODELS.map((m) => m.id).filter(Boolean);
export const STUDIO_LANGUAGES = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati', 'Punjabi', 'Bengali', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Urdu'];
