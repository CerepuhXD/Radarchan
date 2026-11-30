const fs = require('fs');
const readline = require('readline');
const Gun = require('gun');

// Подключаемся к сигнальному серверу
const gun = Gun({
  peers: ['http://localhost:8767/gun']
});

const logFile = './logp2p.txt';

// Функция для обработки и отправки JSON-строки в граф GunDB
function processAndSendLog(jsonLine) {
  if (!jsonLine || !jsonLine.trim()) return;

  try {
    const msg = JSON.parse(jsonLine.trim());
    
    // Валидация: если в JSON нет критических полей, не обрабатываем
    if (!msg.id) return;

    // Создаем или получаем узел для конкретного сообщения
    const messageNode = gun.get(`msg/${msg.id}`);

    // Записываем основные данные сообщения
    messageNode.put({
      id: msg.id,
      timestamp: msg.timestamp,
      comment: msg.comment
    });

    // Если это ответ (есть parent_id), связываем граф
    if (msg.parent_id) {
      const parentNode = gun.get(`msg/${msg.parent_id}`);
      
      // Внутри родителя создаем коллекцию ответов и добавляем сообщение
      parentNode.get('replies').set(messageNode);
      
      // Самому сообщению также указываем ссылку на родителя
      messageNode.get('parent').put(parentNode);
      
      console.log(`-> [Ответ] Отправлено: "${msg.comment}" (ссылается на родителя: ${msg.parent_id})`);
    } else {
      // Если это корневое сообщение, добавляем его в общую ленту главных постов
      gun.get('root_messages').set(messageNode);
      console.log(`-> [Пост]  Отправлено: "${msg.comment}" (ID: ${msg.id})`);
    }

  } catch (e) {
    // Теперь сюда будут падать только реальные ошибки синтаксиса, а не куски недописанных строк
    console.error('Ошибка парсинга JSON строки лога:', e.message, `| Строка: "${jsonLine}"`);
  }
}

// Построчное чтение файла при старте
function readInitialLog() {
  if (!fs.existsSync(logFile)) return;

  const fileStream = fs.createReadStream(logFile, { encoding: 'utf-8' });
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  rl.on('line', (line) => {
    processAndSendLog(line);
  });
}

// Слежение за новыми строками (без риска разрыва чанков)
function startStreaming() {
  readInitialLog();

  let fileSize = fs.existsSync(logFile) ? fs.statSync(logFile).size : 0;
  let tailBuffer = ''; // Буфер для хранения недописанных строк

  fs.watch(logFile, (eventType) => {
    if (eventType === 'change') {
      if (!fs.existsSync(logFile)) return;
      
      const stats = fs.statSync(logFile);
      
      // Если файл был очищен (размер уменьшился), сбрасываем позицию
      if (stats.size < fileSize) {
        fileSize = stats.size;
        tailBuffer = '';
        return;
      }

      if (stats.size > fileSize) {
        const stream = fs.createReadStream(logFile, { start: fileSize, end: stats.size, encoding: 'utf-8' });
        
        stream.on('data', (chunk) => {
          // Добавляем новый кусок к предыдущему остатку
          tailBuffer += chunk;
          
          // Разбиваем по символу новой строки
          const lines = tailBuffer.split('\n');
          
          // Последний элемент массива — это либо пустая строка (если чанк закончился на \n), 
          // либо недописанный кусок JSON, который обработается в следующем чанке.
          tailBuffer = lines.pop(); 

          // Отправляем только гарантированно целые строки
          lines.forEach(line => processAndSendLog(line));
        });

        stream.on('end', () => {
          fileSize = stats.size;
        });
      }
    }
  });

  console.log(`Скрипт запущен. Безопасный трекинг JSON-логов в ${logFile}...`);
}

startStreaming();
