import asyncio
import json
import websockets

async def handle_connection(websocket):
    print("🤖 Клиент подключился")
    try:
        async for message in websocket:
            try:
                # Получаем JSON-строку от браузера
                post_data = json.loads(message)
                print(f"📩 Получен пост: {post_data}")
                
                # ЗАПИСЫВАЕМ В ФАЙЛ НА СЕРВЕРЕ (дописывание в конец)
                with open("logp2p.txt", "a", encoding="utf-8") as file:
                    file.write(json.dumps(post_data) + "\n")
                    
                print("💾 Пост успешно записан в файл logp2p.txt!")
                
            except json.JSONDecodeError:
                print(f"⚠️ Получены некорректные данные (не JSON): {message}")
            except Exception as e:
                print(f"❌ Ошибка при записи: {e}")
                
    except websockets.exceptions.ConnectionClosedOK:
        print("🔌 Клиент отключился")

async def main():
    # В новых версиях библиотека сама понимает handle_connection без дополнительных аргументов
    async with websockets.serve(handle_connection, "localhost", 8765):
        print("🚀 WebSocket-сервер запущен на ws://localhost:8765")
        await asyncio.Future()  # Этот код заставляет сервер работать бесконечно

if __name__ == "__main__":
    # Правильный современный запуск event loop в Python
    asyncio.run(main())
