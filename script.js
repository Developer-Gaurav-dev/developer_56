const words = ["CSS", "JavaScript", "Animations", "Creativity"];
const typedText = document.getElementById("typed-text");
const partyButton = document.getElementById("party-btn");
const canvas = document.getElementById("particle-canvas");
const ctx = canvas.getContext("2d");

let wordIndex = 0;
let charIndex = 0;
let deleting = false;

function typeLoop() {
  const currentWord = words[wordIndex];
  typedText.textContent = deleting
    ? currentWord.slice(0, charIndex--)
    : currentWord.slice(0, charIndex++);

  if (!deleting && charIndex > currentWord.length + 1) {
    deleting = true;
    setTimeout(typeLoop, 800);
    return;
  }

  if (deleting && charIndex < 0) {
    deleting = false;
    wordIndex = (wordIndex + 1) % words.length;
  }

  setTimeout(typeLoop, deleting ? 60 : 120);
}

const particles = [];
let partyMode = false;

function setupCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

function createParticles() {
  particles.length = 0;
  const count = Math.max(40, Math.floor(window.innerWidth / 18));
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 2 + 1,
      dx: (Math.random() - 0.5) * 1.1,
      dy: (Math.random() - 0.5) * 1.1
    });
  }
}

function drawParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles.forEach((p) => {
    p.x += p.dx;
    p.y += p.dy;

    if (p.x < 0 || p.x > canvas.width) p.dx *= -1;
    if (p.y < 0 || p.y > canvas.height) p.dy *= -1;

    ctx.beginPath();
    ctx.fillStyle = partyMode
      ? `hsl(${(p.x + p.y + Date.now() * 0.05) % 360} 100% 65%)`
      : "rgba(150, 200, 255, 0.7)";
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  });

  requestAnimationFrame(drawParticles);
}

partyButton.addEventListener("click", () => {
  partyMode = !partyMode;
  document.body.classList.toggle("party", partyMode);
  partyButton.textContent = partyMode ? "Stop Crazy Mode 🛑" : "Start Crazy Mode ⚡";
});

window.addEventListener("resize", () => {
  setupCanvas();
  createParticles();
});

setupCanvas();
createParticles();
drawParticles();
typeLoop();
