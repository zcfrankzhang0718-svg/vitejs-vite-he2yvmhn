const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve frontend files from root
app.use(express.static(path.join(__dirname, "../")));

// --- Game state ---
const players = {}; // id -> {x,y,role,alive,name}

// Safe spawn points
const safeSpawns = [
  {x:100,y:150},{x:300,y:100},{x:100,y:300},
  {x:300,y:600},{x:100,y:700},
  {x:700,y:150},{x:1000,y:200},
  {x:1000,y:600},{x:800,y:700}
];
let nextSpawnIndex=0;
function getNextSpawn(){ const s=safeSpawns[nextSpawnIndex%safeSpawns.length]; nextSpawnIndex++; return {x:s.x,y:s.y}; }

// Role counts
const roleLimits = { impostor:2, detective:1, engineer:1, crewmate:6 };
let roleCounts = { impostor:0, detective:0, engineer:0, crewmate:0 };

// Assign role
function assignRole(){
  const roles=["impostor","detective","engineer","crewmate"];
  for(let role of roles){
    if(roleCounts[role]<roleLimits[role]){
      roleCounts[role]++;
      return role;
    }
  }
  return "crewmate"; // fallback
}

// Socket.IO
io.on("connection",(socket)=>{
  console.log("Player connected:",socket.id);

  socket.on("joinGame",(name)=>{
    const spawn=getNextSpawn();
    const role=assignRole();
    players[socket.id]={x:spawn.x,y:spawn.y,role,alive:true,name};

    // Send data only to this player
    socket.emit("playerData",{id:socket.id,x:spawn.x,y:spawn.y,role,alive:true,name});

    // Send all current players
    socket.emit("currentPlayers",players);

    // Notify others
    socket.broadcast.emit("newPlayer",{id:socket.id,x:spawn.x,y:spawn.y,role,alive:true,name});
  });

  // Movement
  socket.on("playerMovement",(data)=>{
    if(!players[socket.id]) return;
    players[socket.id].x=data.x;
    players[socket.id].y=data.y;
    socket.broadcast.emit("playerMoved",{id:socket.id,x:data.x,y:data.y});
  });

  // Kill
  socket.on("kill",()=>{
    const me=players[socket.id];
    if(!me || me.role!=="impostor") return;
    const killRange=50;
    for(let id in players){
      if(id===socket.id) continue;
      const p=players[id];
      if(!p.alive) continue;
      if(Math.hypot(p.x-me.x,p.y-me.y)<killRange){
        p.alive=false;
        io.emit("playerKilled",{id});
        break;
      }
    }
  });

  // Sabotage
  socket.on("sabotage",()=>{
    const me=players[socket.id];
    if(!me || me.role!=="impostor") return;
    io.emit("sabotage",{id:socket.id});
  });

  // Vent
  const vents=[{x:300,y:380},{x:900,y:380},{x:580,y:150},{x:580,y:650}];
  socket.on("vent",()=>{
    const me=players[socket.id];
    if(!me || !["impostor","engineer"].includes(me.role)) return;
    const newLoc=vents[Math.floor(Math.random()*vents.length)];
    me.x=newLoc.x; me.y=newLoc.y;
    io.emit("playerMoved",{id:socket.id,x:me.x,y:me.y});
  });

  // Task completion
  socket.on("taskCompleted",()=>{ console.log("Player "+socket.id+" completed a task"); });

  // Revive
  socket.on("revive",()=>{
    const me=players[socket.id];
    if(me){ me.alive=true; io.emit("playerRevived",{id:socket.id}); }
  });

  // Disconnect
  socket.on("disconnect",()=>{
    console.log("Player disconnected:",socket.id);
    delete players[socket.id];
    io.emit("playerDisconnected",socket.id);
  });
});

server.listen(PORT,()=>console.log(`Server running on port ${PORT}`));
