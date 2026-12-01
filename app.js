/* Love Quest — Supabase client game
 * Keep your real Project URL and Publishable key in the two constants below.
 * Project URL must look like https://YOUR-PROJECT.supabase.co (no /rest/v1).
 */
const SUPABASE_URL = 'https://okizmpskikydkmgyhwtr.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_1ZGDfLtbi7REw22F32aTVw_HRUHK9jC';

const questions = [
  ['FIRST IMPRESSIONS', 'What was your first impression of me?'],
  ['SWEET THINGS', 'What little thing I do makes you smile?'],
  ['DREAM DATE', 'If we could teleport for a date right now, where would we go?'],
  ['US', 'Who do you think fell first?'],
  ['COMFORT', 'What is my ultimate comfort food or snack?'],
  ['FUTURE', 'What is one thing you want us to do together someday?'],
  ['FUNNY', 'What silly nickname fits me best?'],
  ['KNOW ME', 'What can instantly improve my mood?'],
  ['ROMANTIC', 'Describe our relationship in three words.'],
  ['WILDCARD', 'What song reminds you of us?']
];

let sb = null;
let room = null;
let playerId = null;
let playerName = '';
let channel = null;
let busy = false;

const $ = id => document.getElementById(id);
const show = id => $(id)?.classList.remove('hidden');
const hide = id => $(id)?.classList.add('hidden');
const msg = (id, text) => { if ($(id)) $(id).textContent = text || ''; };
const randCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const freshState = () => ({ players: [], round: 0, answers: {}, revealed: false, scores: [0, 0], started: false });

function view(id) {
  ['setup', 'lobby', 'game', 'finish'].forEach(hide);
  show(id);
}

function initSupabase() {
  if (!window.supabase?.createClient) {
    msg('setupMsg', 'Supabase library did not load. Check your internet connection and refresh.');
    return false;
  }
  if (!SUPABASE_URL.startsWith('https://') || !SUPABASE_URL.endsWith('.supabase.co') || SUPABASE_URL.includes('PASTE_')) {
    msg('setupMsg', 'Supabase Project URL is missing or invalid. Use the API URL ending in .supabase.co, without /rest/v1.');
    return false;
  }
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('PASTE_')) {
    msg('setupMsg', 'Supabase Publishable key is missing. Add the sb_publishable_ key.');
    return false;
  }
  try {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return true;
  } catch (e) {
    msg('setupMsg', 'Could not initialize Supabase: ' + e.message);
    console.error('Supabase initialization:', e);
    return false;
  }
}

function valid() {
  if (!sb && !initSupabase()) return false;
  playerName = $('nickname')?.value.trim() || '';
  if (!playerName) { msg('setupMsg', 'Choose a nickname first 💗'); return false; }
  try {
    playerId = sessionStorage.getItem('lqPlayer') || crypto.randomUUID();
    sessionStorage.setItem('lqPlayer', playerId);
  } catch (_) {
    playerId = playerId || ('p-' + Math.random().toString(36).slice(2) + Date.now());
  }
  return true;
}

function explainError(action, error) {
  console.error('Love Quest ' + action + ' error:', error);
  const code = error?.code ? ' [' + error.code + ']' : '';
  const detail = error?.message || error?.details || error?.hint || 'Unknown error';
  msg('setupMsg', action + ' failed' + code + ': ' + detail);
}

async function createRoom() {
  if (busy || !valid()) return;
  busy = true;
  msg('setupMsg', 'Creating your room…');
  try {
    let code;
    let result;
    // Retry a few times in the extremely unlikely event of a room-code collision.
    for (let attempt = 0; attempt < 3; attempt++) {
      code = randCode();
      const state = freshState();
      state.players = [{ id: playerId, name: playerName }];
      result = await sb.from('love_rooms').insert({ code, state });
      if (!result.error) break;
      if (result.error.code !== '23505') throw result.error;
    }
    if (result?.error) throw result.error;
    room = code;
    connect();
    view('lobby');
    msg('lobbyMsg', 'Room created! Send the code to your person 💌');
  } catch (error) {
    explainError('Create room', error);
  } finally {
    busy = false;
  }
}

async function joinRoom() {
  if (busy || !valid()) return;
  const code = $('roomCode')?.value.trim().toUpperCase() || '';
  if (code.length !== 6) { msg('setupMsg', 'Enter the 6-character room code.'); return; }
  busy = true;
  msg('setupMsg', 'Joining room…');
  try {
    const { data, error } = await sb.from('love_rooms').select('*').eq('code', code).maybeSingle();
    if (error) throw error;
    if (!data) { msg('setupMsg', 'Room not found. Double-check the code.'); return; }
    const state = data.state;
    if (!Array.isArray(state.players)) throw new Error('Room data is invalid.');
    if (state.players.length >= 2 && !state.players.some(p => p.id === playerId)) {
      msg('setupMsg', 'This room already has two players.'); return;
    }
    if (!state.players.some(p => p.id === playerId)) {
      state.players.push({ id: playerId, name: playerName });
      const update = await sb.from('love_rooms').update({ state }).eq('code', code);
      if (update.error) throw update.error;
    }
    room = code;
    connect();
    view(state.started ? 'game' : 'lobby');
    render(state);
  } catch (error) {
    explainError('Join room', error);
  } finally {
    busy = false;
  }
}

function connect() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('love-' + room)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'love_rooms', filter: 'code=eq.' + room }, payload => {
      if (payload.new?.state) render(payload.new.state);
    })
    .subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.error('Supabase realtime status:', status);
        msg('lobbyMsg', 'Room exists, but live updates are having trouble. Refresh and check Supabase Realtime settings.');
      }
    });
  sb.from('love_rooms').select('*').eq('code', room).maybeSingle()
    .then(({ data, error }) => { if (error) console.error('Room refresh:', error); if (data) render(data.state); });
}

async function updateState(fn) {
  if (!sb || !room) return;
  const { data, error } = await sb.from('love_rooms').select('state').eq('code', room).single();
  if (error) { console.error('Load room state:', error); msg('lobbyMsg', 'Could not load room: ' + error.message); return; }
  const state = data.state;
  fn(state);
  const result = await sb.from('love_rooms').update({ state }).eq('code', room);
  if (result.error) console.error('Save room state:', result.error);
}

function render(state) {
  if (!room || !state) return;
  $('roomLabel').textContent = room;
  $('bigCode').textContent = room;
  $('p1').textContent = state.players[0]?.name || 'Player 1';
  $('p2').textContent = state.players[1]?.name || 'Waiting…';
  if (state.players.length === 2 && !state.started) show('startBtn'); else hide('startBtn');
  if (!state.started) { view('lobby'); return; }
  if (state.round >= questions.length) {
    view('finish');
    const total = state.scores.reduce((a, b) => a + b, 0);
    $('finalScore').textContent = state.scores.join(' — ');
    $('resultTitle').textContent = total >= 5 ? 'Same-brain soulmates! 💗' : 'Different minds, one team ✨';
    $('resultText').textContent = total >= 5 ? 'You matched on so many answers!' : 'The fun is in discovering each other—keep learning!';
    return;
  }
  view('game');
  $('roundPill').textContent = 'ROUND ' + (state.round + 1) + ' / ' + questions.length;
  $('progressFill').style.width = ((state.round + 1) / questions.length * 100) + '%';
  $('category').textContent = questions[state.round][0];
  $('question').textContent = questions[state.round][1];
  $('score1').textContent = state.scores[0];
  $('score2').textContent = state.scores[1];
  $('name1').textContent = state.players[0]?.name || 'Player 1';
  $('name2').textContent = state.players[1]?.name || 'Player 2';
  const myAnswer = state.answers[playerId];
  if (state.revealed) {
    hide('answerArea'); hide('waitingArea'); show('revealArea');
    $('answer1').textContent = state.answers[state.players[0].id] || '—';
    $('answer2').textContent = state.answers[state.players[1].id] || '—';
    $('matchMsg').textContent = state.lastMatch ? '💖 Match! You earned a point each.' : 'Cute answers, even if different!';
    $('nextBtn').textContent = state.round === questions.length - 1 ? 'See our results ✨' : 'Next question →';
  } else {
    hide('revealArea');
    if (myAnswer) { hide('answerArea'); show('waitingArea'); }
    else { show('answerArea'); hide('waitingArea'); $('answer').value = ''; }
  }
}

$('createBtn').onclick = createRoom;
$('joinBtn').onclick = () => {
  show('codeWrap');
  $('roomCode').focus();
  msg('setupMsg', 'Enter your partner’s room code, then tap Join room again.');
  $('joinBtn').onclick = joinRoom;
};
$('copyBtn').onclick = async () => {
  try { await navigator.clipboard.writeText(room); msg('lobbyMsg', 'Code copied! Send it to your person 💌'); }
  catch (_) { msg('lobbyMsg', 'Your room code is ' + room + ' — copy it manually 💌'); }
};
$('startBtn').onclick = () => updateState(state => { state.started = true; });
$('submitBtn').onclick = async () => {
  const answer = $('answer').value.trim();
  if (!answer) return;
  await updateState(state => {
    state.answers[playerId] = answer;
    if (state.players.length === 2 && state.answers[state.players[0].id] && state.answers[state.players[1].id]) {
      state.revealed = true;
      const a = state.answers[state.players[0].id].trim().toLowerCase();
      const b = state.answers[state.players[1].id].trim().toLowerCase();
      state.lastMatch = a === b;
      if (state.lastMatch) state.scores = [state.scores[0] + 1, state.scores[1] + 1];
    }
  });
};
$('nextBtn').onclick = () => updateState(state => { state.round++; state.answers = {}; state.revealed = false; });
function leaveRoom() { if (channel) sb?.removeChannel(channel); channel = null; room = null; view('setup'); }
$('leaveBtn').onclick = $('quitGame').onclick = leaveRoom;
$('againBtn').onclick = () => updateState(state => { state.round = 0; state.answers = {}; state.revealed = false; state.scores = [0, 0]; state.started = true; });
$('homeBtn').onclick = () => { room = null; view('setup'); };

// Initialize early so configuration problems are visible before a player taps Create.
initSupabase();
