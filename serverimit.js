const Gun = require('gun');
const gun = Gun({ peers: ['http://localhost:8767/gun'] });

// Локальное хранилище для сборки актуального дерева в памяти
const dbCache = {
  posts: {},    // Все сообщения по ID: { id, comment, parent_id, replies: [] }
  roots: new Set() // ID только корневых постов
};

console.log('Слушаем P2P сеть и строим динамическое дерево...');

// Функция отрисовки дерева в консоль (вызывается при любых изменениях)
function renderConsole() {
  // Очищаем консоль, чтобы выводить актуальное состояние без дублирования блоков
  console.clear();
  console.log('=== P2P БОРДА (Динамическое обновление) ===\n');

  // Рекурсивный вывод ветки
  function printNode(msgId, depth = 0) {
    const msg = dbCache.posts[msgId];
    if (!msg) return;

    if (depth === 0) {
      console.log(`[Пост] ${msg.comment} (ID: ${msg.id})`);
    } else {
      const indent = '   '.repeat(depth);
      console.log(`${indent}└── [Ответ]: ${msg.comment} (ID: ${msg.id})`);
    }

    // Сортируем ответы по таймстампу (если он есть), чтобы они не прыгали
    if (msg.replies && msg.replies.length > 0) {
      msg.replies.forEach(replyId => {
        printNode(replyId, depth + 1);
      });
    }
  }

  // Рисуем каждый корневой пост
  dbCache.roots.forEach(rootId => {
    printNode(rootId, 0);
    console.log(''); // Отступ между постами
  });
}

// Функция для отслеживания реактивных изменений конкретного сообщения
function trackMessage(msgId) {
  if (dbCache.posts[msgId]) return; // Уже отслеживаем

  // Инициализируем структуру в кэше
  dbCache.posts[msgId] = { id: msgId, comment: '', replies: [] };

  const msgNode = gun.get(`msg/${msgId}`);

  // Слушаем изменения полей самого сообщения
  msgNode.on((data) => {
    if (!data) return;
    dbCache.posts[msgId].comment = data.comment || 'Без текста';
    renderConsole();
  });

  // Слушаем коллекцию ответов (replies) этого сообщения
  msgNode.get('replies').map().on((replyData, replyKey) => {
    if (!replyData || !replyData.id) return;

    const replyId = replyData.id;

    // Добавляем ID ответа в массив родителя, если его там еще нет
    if (!dbCache.posts[msgId].replies.includes(replyId)) {
      dbCache.posts[msgId].replies.push(replyId);
    }

    // Запускаем отслеживание для этого ответа (обеспечивает бесконечную вложенность)
    trackMessage(replyId);
    renderConsole();
  });
}

// Слушаем появление новых корневых постов
gun.get('root_messages').map().on((rootMsg) => {
  if (rootMsg && rootMsg.id) {
    dbCache.roots.add(rootMsg.id);
    trackMessage(rootMsg.id);
    renderConsole();
  }
});
