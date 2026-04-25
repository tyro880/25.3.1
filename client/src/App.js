import React, { useState, useEffect, useRef, useCallback } from 'react';
import io from 'socket.io-client';
import HandPoseDetector from './components/HandPoseDetector';
import { GESTURE_NAMES, GESTURE_EMOJIS } from './utils/gestureUtils';

const SERVER_URL = 'http://localhost:3001';

const App = () => {
  const [socket, setSocket] = useState(null);
  const [gameState, setGameState] = useState('lobby');
  const [playerName, setPlayerName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [players, setPlayers] = useState([]);
  const [currentRound, setCurrentRound] = useState(0);
  const [maxRounds, setMaxRounds] = useState(3);
  const [myGesture, setMyGesture] = useState(null);
  const [lastGesture, setLastGesture] = useState(null);
  const [roundResult, setRoundResult] = useState(null);
  const [gameWinner, setGameWinner] = useState(null);
  const [error, setError] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [opponentGesture, setOpponentGesture] = useState(null);
  const [isGestureLocked, setIsGestureLocked] = useState(false);

  const initSocket = useCallback(() => {
    const newSocket = io(SERVER_URL);
    
    newSocket.on('connect', () => {
      console.log('已连接到服务器');
    });

    newSocket.on('roomUpdated', (data) => {
      console.log('房间更新:', data);
      setPlayers(data.players);
    });

    newSocket.on('gameStarted', (data) => {
      console.log('游戏开始:', data);
      setCurrentRound(data.round);
      setMaxRounds(data.maxRounds);
      setPlayers(data.players);
      setGameState('playing');
      setRoundResult(null);
      setIsGestureLocked(false);
    });

    newSocket.on('roundResult', (data) => {
      console.log('回合结果:', data);
      setRoundResult(data);
      setOpponentGesture(data.gestures[players.find(p => p.id !== newSocket.id)?.id]);
      
      const myId = newSocket.id;
      const myScore = data.scores[myId];
      
      setPlayers(prev => prev.map(p => ({
        ...p,
        score: data.scores[p.id]
      })));
      
      setIsGestureLocked(true);
    });

    newSocket.on('nextRound', (data) => {
      console.log('下一回合:', data);
      setCurrentRound(data.round);
      setPlayers(data.players);
      setRoundResult(null);
      setMyGesture(null);
      setOpponentGesture(null);
      setIsGestureLocked(false);
    });

    newSocket.on('gameFinished', (data) => {
      console.log('游戏结束:', data);
      setGameWinner(data);
      setGameState('finished');
    });

    newSocket.on('playerLeft', (data) => {
      console.log('玩家离开:', data);
      setError(`玩家 ${data.playerName} 离开了游戏`);
      setGameState('lobby');
    });

    newSocket.on('disconnect', () => {
      console.log('与服务器断开连接');
      setError('与服务器断开连接');
    });

    setSocket(newSocket);
    return newSocket;
  }, [players]);

  useEffect(() => {
    const newSocket = initSocket();
    
    return () => {
      if (newSocket) {
        newSocket.disconnect();
      }
    };
  }, [initSocket]);

  const handleCreateRoom = () => {
    if (!playerName.trim()) {
      setError('请输入您的昵称');
      return;
    }

    setError('');
    socket.emit('createRoom', playerName.trim(), (response) => {
      if (response.success) {
        setRoomId(response.roomId);
        setGameState('waiting');
        setPlayers([{ id: socket.id, name: playerName.trim(), score: 0 }]);
      }
    });
  };

  const handleJoinRoom = () => {
    if (!playerName.trim()) {
      setError('请输入您的昵称');
      return;
    }
    if (!joinRoomId.trim()) {
      setError('请输入房间号');
      return;
    }

    setError('');
    socket.emit('joinRoom', { 
      roomId: joinRoomId.trim().toUpperCase(), 
      playerName: playerName.trim() 
    }, (response) => {
      if (response.success) {
        setRoomId(joinRoomId.trim().toUpperCase());
        setPlayers(response.roomInfo.players);
        setGameState('waiting');
      } else {
        setError(response.message);
      }
    });
  };

  const handleReady = () => {
    setIsReady(true);
    socket.emit('playerReady', (response) => {
      if (!response.success) {
        setError(response.message);
        setIsReady(false);
      }
    });
  };

  const handleGestureDetected = useCallback((gesture) => {
    if (gameState !== 'playing' || isGestureLocked) return;
    
    setMyGesture(gesture);
    
    if (gesture && gesture !== lastGesture) {
      setLastGesture(gesture);
      socket.emit('submitGesture', gesture, (response) => {
        if (response.success) {
          setIsGestureLocked(true);
        }
      });
    }
  }, [gameState, socket, lastGesture, isGestureLocked]);

  const handlePlayAgain = () => {
    setGameState('lobby');
    setRoomId('');
    setJoinRoomId('');
    setPlayers([]);
    setCurrentRound(0);
    setMyGesture(null);
    setOpponentGesture(null);
    setRoundResult(null);
    setGameWinner(null);
    setError('');
    setIsReady(false);
    setIsGestureLocked(false);
    setLastGesture(null);
  };

  const getMyScore = () => {
    if (!socket) return 0;
    const me = players.find(p => p.id === socket.id);
    return me?.score || 0;
  };

  const getOpponentScore = () => {
    if (!socket) return 0;
    const opponent = players.find(p => p.id !== socket.id);
    return opponent?.score || 0;
  };

  const getOpponentName = () => {
    if (!socket) return '';
    const opponent = players.find(p => p.id !== socket.id);
    return opponent?.name || '';
  };

  const getStatusText = () => {
    if (gameState === 'waiting') {
      if (players.length < 2) {
        return '等待对手加入...';
      }
      return isReady ? '等待对手准备...' : '点击准备按钮开始';
    }
    if (gameState === 'playing') {
      if (roundResult) {
        return '回合结束，准备下一回合...';
      }
      return isGestureLocked ? '等待对手出招...' : '出拳！';
    }
    return '';
  };

  return (
    <div className="app">
      <h1 className="title">✊ 手势对战游戏 🖐️</h1>
      
      {error && <div className="error">{error}</div>}

      {gameState === 'lobby' && (
        <div className="lobby">
          <h2>欢迎来到手势对战</h2>
          
          <div className="form-group">
            <label>您的昵称</label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="请输入您的昵称"
            />
          </div>

          <button className="btn btn-primary" onClick={handleCreateRoom}>
            创建房间
          </button>

          <div style={{ margin: '20px 0', textAlign: 'center', color: '#999' }}>
            —— 或者 ——
          </div>

          <div className="form-group">
            <label>房间号</label>
            <input
              type="text"
              value={joinRoomId}
              onChange={(e) => setJoinRoomId(e.target.value)}
              placeholder="请输入房间号"
              maxLength={6}
            />
          </div>

          <button className="btn btn-secondary" onClick={handleJoinRoom}>
            加入房间
          </button>
        </div>
      )}

      {gameState === 'waiting' && (
        <div className="lobby">
          <div className="room-info">
            <h3>房间号</h3>
            <div className="room-code">{roomId}</div>
            <p style={{ marginTop: '10px', color: '#666' }}>
              请将房间号分享给对手
            </p>
          </div>

          <div style={{ margin: '20px 0' }}>
            <h3 style={{ marginBottom: '15px', color: '#333' }}>当前玩家</h3>
            {players.map((player, index) => (
              <div
                key={player.id}
                style={{
                  padding: '12px',
                  background: player.id === socket?.id ? '#e8f4fd' : '#f8f9fa',
                  borderRadius: '8px',
                  marginBottom: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span>
                  {index + 1}. {player.name}
                  {player.id === socket?.id && ' (你)'}
                </span>
                {player.ready && (
                  <span style={{ color: '#28a745', fontWeight: 'bold' }}>
                    ✓ 已准备
                  </span>
                )}
              </div>
            ))}
          </div>

          {players.length >= 2 && !isReady && (
            <button className="btn btn-success" onClick={handleReady}>
              准备开始
            </button>
          )}

          <button className="btn btn-secondary" onClick={handlePlayAgain}>
            返回大厅
          </button>
        </div>
      )}

      {(gameState === 'playing' || gameState === 'finished') && (
        <div className="game-container">
          <div className="game-header">
            <div className="score-board">
              <div className="player-score">
                <div className="name">你</div>
                <div className="score">{getMyScore()}</div>
              </div>
              <div className="vs">VS</div>
              <div className="player-score">
                <div className="name">{getOpponentName() || '对手'}</div>
                <div className="score">{getOpponentScore()}</div>
              </div>
            </div>
            <div className={`game-status status-${gameState}`}>
              {getStatusText()}
            </div>
          </div>

          <div className="main-content">
            <HandPoseDetector
              onGestureDetected={handleGestureDetected}
              disabled={gameState !== 'playing' || isGestureLocked}
            />

            <div className="info-section">
              <div className="round-info">
                <div className="round-number">
                  第 {currentRound} 回合
                </div>
                <div className="round-label">
                  三局两胜
                </div>
              </div>

              {gameState === 'playing' && (
                <div className="opponent-info">
                  <h3>对手状态</h3>
                  <div className="opponent-gesture">
                    {roundResult && opponentGesture ? (
                      <div>
                        <span className="gesture-emoji">{GESTURE_EMOJIS[opponentGesture]}</span>
                        <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>
                          {GESTURE_NAMES[opponentGesture]}
                        </div>
                      </div>
                    ) : isGestureLocked ? (
                      <div className="waiting">
                        <span style={{ fontSize: '3rem' }}>❓</span>
                        <div>等待对手出招...</div>
                      </div>
                    ) : (
                      <div className="waiting">
                        <span style={{ fontSize: '3rem' }}>👀</span>
                        <div>请做出手势</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {roundResult && (
                <div className="round-result">
                  <h3>回合结果</h3>
                  <div className="result-detail">
                    <div className="result-gesture">
                      <div className="player-name">你</div>
                      <span className="gesture-emoji">
                        {GESTURE_EMOJIS[roundResult.gestures[socket?.id]]}
                      </span>
                      <div>{GESTURE_NAMES[roundResult.gestures[socket?.id]]}</div>
                    </div>
                    <div style={{ fontSize: '2rem', color: '#999' }}>VS</div>
                    <div className="result-gesture">
                      <div className="player-name">{getOpponentName()}</div>
                      <span className="gesture-emoji">
                        {GESTURE_EMOJIS[opponentGesture]}
                      </span>
                      <div>{GESTURE_NAMES[opponentGesture]}</div>
                    </div>
                  </div>
                  {roundResult.winner === 0 ? (
                    <div className="result-draw">平局！</div>
                  ) : (
                    <div className="result-winner">
                      {(roundResult.winner === 1 && players[0]?.id === socket?.id) ||
                       (roundResult.winner === 2 && players[1]?.id === socket?.id)
                        ? '你赢了这回合！'
                        : '对手赢了这回合'
                      }
                    </div>
                  )}
                </div>
              )}

              {gameState === 'finished' && gameWinner && (
                <div className="game-over">
                  <h2>
                    {gameWinner.winner === socket?.id ? '🎉 你赢了！' : '😢 你输了'}
                  </h2>
                  <div className="winner-name">{gameWinner.winnerName} 获胜！</div>
                  <div className="final-score">
                    最终比分: {getMyScore()} - {getOpponentScore()}
                  </div>
                  <button
                    className="btn btn-primary"
                    style={{ marginTop: '20px' }}
                    onClick={handlePlayAgain}
                  >
                    再来一局
                  </button>
                </div>
              )}

              {gameState === 'playing' && !roundResult && (
                <div style={{ marginTop: 'auto', textAlign: 'center', padding: '15px', background: '#f8f9fa', borderRadius: '8px' }}>
                  <p style={{ color: '#666', fontSize: '0.9rem' }}>
                    ✊ 石头 = 握拳<br/>
                    🖐️ 布 = 张开手掌<br/>
                    ✌️ 剪刀 = 伸出食指和中指
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
