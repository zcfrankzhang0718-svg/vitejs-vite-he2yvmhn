// ===== main.js =====
document.addEventListener("DOMContentLoaded", () => {
  const joinScreen = document.getElementById("joinScreen");
  const joinBtn = document.getElementById("joinBtn");
  const playerNameInput = document.getElementById("playerName");
  const canvas = document.getElementById("gameCanvas");
  const buttonsDiv = document.getElementById("buttons");
  const ctx = canvas.getContext("2d");

  const socket = io(); // connects to same server

  let localId = null;
  let localPlayer = { x:0, y:0, role:null, alive:true };
  let players = {};

  // Floors for movement
  const floors=[
    {x:0,y:0,w:580,h:380},{x:0,y:420,w:580,h:380},
    {x:620,y:0,w:580,h:380},{x:620,y:420,w:580,h:380},
    {x:290,y:380,w:620,h:40},{x:580,y:140,w:40,h:520}
  ];

  // Tasks
  const tasks=[ {x:150,y:150},{x:150,y:630},{x:1050,y:150},{x:1050,y:630} ];

  // Join button
  joinBtn.onclick = () => {
    const name = playerNameInput.value.trim();
    if(!name) return alert("Enter your name!");
    console.log("Emitting joinGame for", name);
    socket.emit("joinGame", name);
  };

  // Receive assigned player data
  socket.on("playerData",(data)=>{
    localId = data.id;
    localPlayer = {...data};
    players[localId] = {...data};
    joinScreen.style.display="none";
    canvas.style.display="block";
    buttonsDiv.style.display="block";
  });

  socket.on("currentPlayers",(serverPlayers)=>{ players=serverPlayers; });
  socket.on("newPlayer",(player)=>{ players[player.id]=player; });
  socket.on("playerDisconnected",(id)=>{ delete players[id]; });
  socket.on("playerMoved",(data)=>{ if(players[data.id]){ players[data.id].x=data.x; players[data.id].y=data.y; } });
  socket.on("playerKilled",(data)=>{ if(players[data.id]) players[data.id].alive=false; if(data.id===localId) localPlayer.alive=false; });
  socket.on("playerRevived",(data)=>{ if(players[data.id]) players[data.id].alive=true; if(data.id===localId) localPlayer.alive=true; });
  let sabotaging=false;
  socket.on("sabotage",()=>{ sabotaging=true; setTimeout(()=>sabotaging=false,3000); });

  // Movement
  const keysDown={};
  document.addEventListener("keydown",(e)=>{ keysDown[e.key.toLowerCase()]=true; });
  document.addEventListener("keyup",(e)=>{ keysDown[e.key.toLowerCase()]=false; });
  const speed=3;
  function canMoveTo(x,y){ for(let r of floors){ if(x>=r.x&&x<=r.x+r.w && y>=r.y&&y<=r.y+r.h) return true;} return false; }

  // Action buttons
  document.getElementById("actionKill").onclick = ()=>{ if(localPlayer.role==="impostor") socket.emit("kill"); };
  document.getElementById("actionSabotage").onclick = ()=>{ if(localPlayer.role==="impostor") socket.emit("sabotage"); };
  document.getElementById("actionVent").onclick = ()=>{ if(["impostor","engineer"].includes(localPlayer.role)) socket.emit("vent"); };
  document.getElementById("actionTask").onclick = ()=>{
    for(let task of tasks){
      if(Math.hypot(localPlayer.x-task.x, localPlayer.y-task.y)<30){ socket.emit("taskCompleted"); break; }
    }
  };
  document.getElementById("actionRevive").onclick = ()=>{ socket.emit("revive"); };

  document.addEventListener("keydown",(e)=>{
    if(e.repeat) return;
    const k=e.key.toLowerCase();
    if(k==="x"){ if(localPlayer.role==="impostor") socket.emit("kill"); }
    if(k==="z"){ if(localPlayer.role==="impostor") socket.emit("sabotage"); }
    if(k==="t"){ document.getElementById("actionTask").onclick(); }
    if(k==="v"){ if(["impostor","engineer"].includes(localPlayer.role)) socket.emit("vent"); }
    if(k==="r"){ document.getElementById("actionRevive").onclick(); }
  });

  function gameLoop(){
    if(localPlayer.alive){
      let nx=localPlayer.x, ny=localPlayer.y;
      if(keysDown["arrowleft"]||keysDown["a"]) nx-=speed;
      if(keysDown["arrowright"]||keysDown["d"]) nx+=speed;
      if(keysDown["arrowup"]||keysDown["w"]) ny-=speed;
      if(keysDown["arrowdown"]||keysDown["s"]) ny+=speed;
      if(canMoveTo(nx,localPlayer.y)) localPlayer.x=nx;
      if(canMoveTo(localPlayer.x,ny)) localPlayer.y=ny;
      socket.emit("playerMovement",{x:localPlayer.x,y:localPlayer.y});
    }

    // Draw map
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="#555"; floors.forEach(r=>ctx.fillRect(r.x,r.y,r.w,r.h));

    // Tasks
    ctx.fillStyle="#0a0"; tasks.forEach(t=>{ ctx.beginPath(); ctx.arc(t.x,t.y,15,0,2*Math.PI); ctx.fill(); });

    // Players
    for(let id in players){
      const p=players[id]; if(!p.alive) continue;
      ctx.beginPath();
      ctx.strokeStyle=(id===localId)?"#000":"#555"; ctx.lineWidth=(id===localId)?3:2;
      ctx.fillStyle = p.role==="impostor"?"#d33":p.role==="engineer"?"#3ad":p.role==="detective"?"#ad3":"#3a3";
      ctx.arc(p.x,p.y,12,0,2*Math.PI); ctx.fill(); ctx.stroke();
    }

    if(sabotaging){ ctx.fillStyle="rgba(255,0,0,0.2)"; ctx.fillRect(0,0,canvas.width,canvas.height); }
    requestAnimationFrame(gameLoop);
  }
  gameLoop();
});
