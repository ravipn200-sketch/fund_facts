export const VOICE_LANGUAGES = [
  {
    code: 'en-IN',
    short: 'EN',
    label: 'English',
    nativeLabel: 'English',
    ttsPrefix: 'en',
    voiceNameHints: ['english', 'india', 'en-in'],
    placeholder: 'Ask or speak a fund name...',
    listeningText: 'Listening... speak your question',
  },
  {
    code: 'kn-IN',
    short: 'KN',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    ttsPrefix: 'kn',
    voiceNameHints: ['kannada', 'kn-in'],
    placeholder: 'ಪ್ರಶ್ನೆ ಕೇಳಿ ಅಥವಾ ಫಂಡ್ ಹೆಸರು ಹೇಳಿ...',
    listeningText: 'ಆಲಿಸುತ್ತಿದೆ... ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ',
  },
  {
    code: 'hi-IN',
    short: 'HI',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    ttsPrefix: 'hi',
    voiceNameHints: ['hindi', 'hi-in'],
    placeholder: 'सवाल पूछें या फंड का नाम बोलें...',
    listeningText: 'सुन रहा है... अपना सवाल बोलें',
  },
  {
    code: 'ta-IN',
    short: 'TA',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    ttsPrefix: 'ta',
    voiceNameHints: ['tamil', 'ta-in'],
    placeholder: 'கேள்வி கேட்கவும் அல்லது ஃபண்ட் பெயரை கூறவும்...',
    listeningText: 'கேட்கிறது... உங்கள் கேள்வியைக் கூறவும்',
  },
  {
    code: 'te-IN',
    short: 'TE',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    ttsPrefix: 'te',
    voiceNameHints: ['telugu', 'te-in'],
    placeholder: 'ప్రశ్న అడగండి లేదా ఫండ్ పేరు చెప్పండి...',
    listeningText: 'వింటోంది... మీ ప్రశ్నను చెప్పండి',
  },
  {
    code: 'ml-IN',
    short: 'ML',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    ttsPrefix: 'ml',
    voiceNameHints: ['malayalam', 'ml-in'],
    placeholder: 'ചോദ്യം ചോദിക്കുക അല്ലെങ്കിൽ ഫണ്ട് പേര് പറയുക...',
    listeningText: 'കേൾക്കുന്നു... നിങ്ങളുടെ ചോദ്യം പറയുക',
  },
];

export const DEFAULT_VOICE_LANGUAGE = 'en-IN';

export function getLanguageByCode(code) {
  return (
    VOICE_LANGUAGES.find((lang) => lang.code === code) ||
    VOICE_LANGUAGES[0]
  );
}
