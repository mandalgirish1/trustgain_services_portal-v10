require('dotenv').config();
const cluster = require('cluster');
const os = require('os');
const path = require('path');

const numCPUs = Math.min(os.cpus().length || 2, parseInt(process.env.WEB_CONCURRENCY || '4', 10));

if (cluster.isPrimary) {
  console.log(`\n=============================================================`);
  console.log(`  TRUSTGAIN SERVICES - HIGH-CONCURRENCY CLUSTER MASTER`);
  console.log(`  Spawning ${numCPUs} worker processes for parallel request handling...`);
  console.log(`=============================================================\n`);

  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    console.warn(`Worker ${worker.process.pid} exited (${signal || code}). Respawning...`);
    cluster.fork();
  });
} else {
  require(path.join(__dirname, 'server.js'));
}
