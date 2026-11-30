# Siguientes pasos

> Actualizado: 2026-11-29, con la **Entrega 1 lista** para presentar el lunes 30. Pensado para **empezar una sesión nueva de Claude Code**.
> **Claude reescribe este archivo al terminar cada fase.**

## 1. Dónde estamos

- **Hecho y probado en el teléfono:**
  - todo el alcance mínimo de la Entrega 1 (C-20): Fases 1 y 3 a 9;
  - la Tienda de recompensas reales (Fase 10, parcial);
  - el extra 1: ánimo, mini desafío y mensajes por categoría (R-39).
- **Probado solo con pruebas automáticas:** el cierre automático de las 04:00 y "Deshacer Día Finalizado". En el teléfono, el deshacer se negó correctamente porque ya había un desafío completado.
- **Pruebas:** 240 en Jest. `npx tsc --noEmit` y `npx expo lint` sin errores.
- **Git:**
  - Rama actual: `feature/animo-mini-mensajes`, subida a GitHub y sin PR todavía.
  - PR apilados abiertos: #1 (Fases 1–6) ← #2 (Fase 7) ← #3 (Fases 8–9) ← #4 (Fase 10).
- **Decisiones abiertas** (ninguna bloquea): P-36, P-38, P-40 y P-56. P-60 está aplazada.

## 2. Material de la entrega (30-nov)

| Tarea | Qué entregar | Dónde está |
|---|---|---|
| 1. Proyecto comprimido + enlace | `TheLifeGame_Entrega1.zip` (código sin `node_modules`). Enlace: el ZIP subido a Drive o el repositorio público | `C:\Users\USUARIO\Desktop\Estudio\Entrega1_TheLifeGame\` |
| 2. APK | `TheLifeGame.apk`, compilado con EAS Build (ver §3) | Lo descarga el equipo desde expo.dev |
| 3. SQL final | `the_life_game_mysql.sql` (copia de `docs/schema/mysql_v1.sql`) | Carpeta de la entrega |
| Guía para el profesor | `GUIA_DE_PRUEBA.md` (copia de `docs/GUIA_DE_PRUEBA.md`) | Carpeta de la entrega y dentro del ZIP |

## 3. Cómo generar el APK (una vez)

Este PC no tiene el SDK de Android (y Java es la 8), así que se compila en la **nube de Expo** (gratis, con una cuenta de expo.dev):

```bash
cd app
npx eas-cli login                                  # cuenta de expo.dev
npx eas-cli build -p android --profile preview     # acepta crear el proyecto EAS
```

- Tarda entre 10 y 30 minutos (cola gratuita).
- Al terminar, da un enlace para descargar el `.apk`.
- La primera vez:
  - EAS ofrece generar el **keystore**: responde que sí;
  - añade `extra.eas.projectId` a `app/app.json`: hay que hacer commit de ese cambio.
- `app/eas.json` ya tiene el perfil `preview` (APK) y el perfil `production` (AAB para Google Play).

## 4. Después de presentar

1. **Merge de los PR** en orden (#1 → #2 → #3 → #4) y abrir el PR de `feature/animo-mini-mensajes` sobre `feature/fase-10-tienda` (`GIT_WORKFLOW.md` §8).
2. **Superdesafío:**
   - Al llegar a 0 HP se crea **uno**, con una tarea por hábito activo (`super_challenge_tasks`), sin plazo y sin Hojas ni XP (RN-DES-13, RN-HP-08).
   - Completarlo todo deja HP = 20 (ESC-23). La cancelación ya existe (`cancelActiveSuperChallenge`, ESC-22).
   - Falta la tarjeta en Desafíos.
   - Las tablas ya existen en SQLite y en MySQL.
3. **Pulido gráfico** (C-22): fuente pixel (*Press Start 2P*, OFL), iconos de las pestañas, corazones. Depende en parte de P-38.
4. **Fase 2 (backend Express + MySQL)** cuando el profesor dé la IP, el puerto, el usuario y la contraseña. El esquema está listo en `docs/schema/mysql_v1.sql`; faltan `auth_sessions` y `user_backups`.
5. Más tarde:
   - Fase 11 (sincronización y seguridad);
   - cosméticos y avatar (resto de la Fase 10);
   - recordatorios (P-47);
   - música (P-60).

## 5. Cómo continuar en una sesión nueva de Claude Code

1. Abrir la terminal en la **raíz** del repositorio y ejecutar `claude` (carga `CLAUDE.md` y `.claude/rules/`).
2. Comprobar la rama: `git switch feature/animo-mini-mensajes`.
3. Para probar: en `app/`, `npx expo start -c` y escanear el QR con Expo Go (SDK 58). Sin la misma Wi-Fi: `npx expo start --tunnel`.

## 6. Si Expo Go falla al abrir

- `Cannot find native module 'ExpoSQLite'` → `Ctrl+C` y `npx expo start -c` (caché de Metro). Detalle en `ARCHITECTURE.md` §10.
- Desactivar la actualización automática de Expo Go en la Play Store antes de la presentación.
