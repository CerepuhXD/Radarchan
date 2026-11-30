const http = require('http');
const Gun = require('gun');

const server = http.createServer().listen(8767, () => {
  console.log('Сигнальный Gun-сервер запущен на порту 8767');
});

Gun({ web: server });
