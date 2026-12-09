# Switcherino Telegram

Lee el grupo de Telegram «Switcherino 2» **con tu propia cuenta** (sin meter bots en el grupo) y manda a GameVault
cada mensaje con un enlace de YouTube. La web lo pone en la playlist en marcha, en el día que toca y a nombre de quien lo escribió.

- Primera vez: doble clic en `SwitcherinoTelegram.exe`. Pide el *api_id* y el *api_hash* de https://my.telegram.org
  (API development tools), tu número y el código que te llega a Telegram. Busca el grupo y se queda funcionando sin
  ventana, arrancando con Windows. Empieza por lo escrito desde las 00:00 de ese día.
- Mira el grupo cada 45 s. Si el PC estuvo apagado, al volver manda lo que se escribió mientras tanto.
- La clave para hablar con la web la coge de `C:\xampp\htdocs\gamevault\data\telegram.json` (la crea si no está).
- Abriéndolo otra vez con doble clic: estado, lo último que ha hecho, reiniciar, volver a entrar o desinstalar.
- Todo lo suyo queda en `%LOCALAPPDATA%\SwitcherinoTelegram` (la sesión de Telegram incluida: no la compartas).

Construir el .exe: en Windows, `npm i && npx @yao-pkg/pkg . --targets node22-win-x64 --output dist/SwitcherinoTelegram.exe`. Hay que compilarlo en Windows (desde Linux sale un .exe que se cierra nada más abrirlo); GitHub Actions lo hace y lo prueba solo (`.github/workflows/switcherino-telegram.yml`, el .exe queda en «Artifacts»).

Si algo falla al arrancar, la ventana no se cierra: enseña el error y lo apunta en `SwitcherinoTelegram-error.txt`, junto al programa.
