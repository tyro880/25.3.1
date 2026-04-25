const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const rooms = new Map();
const waitingPlayers = new Map();

const GESTURES = ['rock', 'paper', 'scissors'];

function determineWinner(gesture1, gesture2) {
  if (gesture1 === gesture2) return 0;
  if (
    (gesture1 === 'rock' && gesture2 === 'scissors') ||
    (gesture1 === 'paper' && gesture2 === 'rock') ||
    (gesture1 === 'scissors' && gesture2 === 'paper')
  ) {
    return 1;
  }
  return 2;
}

function getRoomByPlayerId(playerId) {
  for (const [roomId, room] of rooms) {
    if (room.players.some(p => p.id === playerId)) {
      return { roomId, room };
    }
  }
  return null;
}

io.on('connection', (socket) => {
  console.log('玩家连接:', socket.id);

  socket.on('createRoom', (playerName, callback) => {
    const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    
    rooms.set(roomId, {
      id: roomId,
      players: [{
        id: socket.id,
        name: playerName,
        score: 0,
        ready: false,
        currentGesture: null
      }],
      round: 0,
      maxRounds: 3,
      gameState: 'waiting',
      gestures: {}
    });

    socket.join(roomId);
    callback({ success: true, roomId });
    console.log(`房间 ${roomId} 由 ${playerName} 创建`);
  });

  socket.on('joinRoom', ({ roomId, playerName }, callback) => {
    const room = rooms.get(roomId);
    
    if (!room) {
      callback({ success: false, message: '房间不存在' });
      return;
    }
    
    if (room.players.length >= 2) {
      callback({ success: false, message: '房间已满' });
      return;
    }

    room.players.push({
      id: socket.id,
      name: playerName,
      score: 0,
      ready: false,
      currentGesture: null
    });

    socket.join(roomId);
    room.gameState = 'ready';

    const roomInfo = {
      roomId,
      players: room.players.map(p => ({ id: p.id, name: p.name, score: p.score })),
      gameState: room.gameState
    };

    io.to(roomId).emit('roomUpdated', roomInfo);
    callback({ success: true, roomInfo });
    console.log(`玩家 ${playerName} 加入房间 ${roomId}`);
  });

  socket.on('playerReady', (callback) => {
    const roomData = getRoomByPlayerId(socket.id);
    if (!roomData) {
      callback({ success: false, message: '不在房间中' });
      return;
    }

    const { roomId, room } = roomData;
    const player = room.players.find(p => p.id === socket.id);
    if (player) {
      player.ready = true;
    }

    const allReady = room.players.every(p => p.ready);
    
    if (allReady && room.players.length === 2) {
      room.gameState = 'playing';
      room.round = 1;
      room.gestures = {};
      
      io.to(roomId).emit('gameStarted', {
        round: room.round,
        maxRounds: room.maxRounds,
        players: room.players.map(p => ({ id: p.id, name: p.name, score: p.score }))
      });
    } else {
      io.to(roomId).emit('roomUpdated', {
        roomId,
        players: room.players.map(p => ({ id: p.id, name: p.name, score: p.score, ready: p.ready })),
        gameState: room.gameState
      });
    }

    callback({ success: true });
  });

  socket.on('submitGesture', (gesture, callback) => {
    const roomData = getRoomByPlayerId(socket.id);
    if (!roomData) {
      callback({ success: false, message: '不在房间中' });
      return;
    }

    const { roomId, room } = roomData;
    
    if (!GESTURES.includes(gesture)) {
      callback({ success: false, message: '无效手势' });
      return;
    }

    const player = room.players.find(p => p.id === socket.id);
    if (player) {
      player.currentGesture = gesture;
    }
    room.gestures[socket.id] = gesture;

    callback({ success: true });

    if (Object.keys(room.gestures).length === 2) {
      const player1 = room.players[0];
      const player2 = room.players[1];
      const gesture1 = room.gestures[player1.id];
      const gesture2 = room.gestures[player2.id];

      const winner = determineWinner(gesture1, gesture2);
      
      if (winner === 1) {
        player1.score++;
      } else if (winner === 2) {
        player2.score++;
      }

      io.to(roomId).emit('roundResult', {
        round: room.round,
        gestures: {
          [player1.id]: gesture1,
          [player2.id]: gesture2
        },
        winner,
        scores: {
          [player1.id]: player1.score,
          [player2.id]: player2.score
        }
      });

      if (player1.score >= 2 || player2.score >= 2) {
        const gameWinner = player1.score >= 2 ? player1.id : player2.id;
        room.gameState = 'finished';
        
        io.to(roomId).emit('gameFinished', {
          winner: gameWinner,
          winnerName: player1.score >= 2 ? player1.name : player2.name,
          finalScores: {
            [player1.id]: player1.score,
            [player2.id]: player2.score
          }
        });
      } else {
        room.round++;
        room.gestures = {};
        player1.currentGesture = null;
        player2.currentGesture = null;

        setTimeout(() => {
          io.to(roomId).emit('nextRound', {
            round: room.round,
            players: room.players.map(p => ({ id: p.id, name: p.name, score: p.score }))
          });
        }, 2000);
      }
    }
  });

  socket.on('disconnect', () => {
    console.log('玩家断开连接:', socket.id);
    
    const roomData = getRoomByPlayerId(socket.id);
    if (roomData) {
      const { roomId, room } = roomData;
      
      io.to(roomId).emit('playerLeft', {
        playerId: socket.id,
        playerName: room.players.find(p => p.id === socket.id)?.name
      });
      
      rooms.delete(roomId);
      console.log(`房间 ${roomId} 已解散`);
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`手势对战游戏后端服务运行在端口 ${PORT}`);
});
