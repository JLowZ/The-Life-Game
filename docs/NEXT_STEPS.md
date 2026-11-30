# Siguientes pasos

> Actualizado: 2026-11-29, al cerrar el extra 1 (ánimo + mini desafío + mensajes). Pensado para **empezar una sesión nueva de Claude Code**.
> **Claude reescribe este archivo al terminar cada fase.**

## 1. Dónde estamos

- **Hechas y probadas en Expo Go:** Fases 1, 3 a 9 y 10 (solo recompensas reales). Cubren todo el alcance mínimo de la Entrega 1 (C-20).
- **Extra 1 hecho y probado:** ánimo + mini desafío + mensajes por categoría (R-39 **aprobada** con cambios: mensajes al azar sin repetir y estados Genial, Feliz, Neutral, Con pocas ganas, Triste; CT-27).
- **Pruebas automáticas:** 238 (Jest). `npx tsc --noEmit` y `npx expo lint` sin errores.
- **Git:** rama `feature/animo-mini-mensajes` (sale de `feature/fase-10-tienda`), **con commit local y sin push**: el equipo pidió no subirla hasta tener el Superdesafío. PR apilados abiertos: #1 (Fases 1–6) ← #2 (Fase 7) ← #3 (Fases 8–9) ← #4 (Fase 10). El merge se hace en orden, empezando por el #1 (`GIT_WORKFLOW.md` §8).
- **Decisiones abiertas** (ninguna bloquea): P-36, P-38, P-40, P-56. P-60 aplazada.

## 2. Siguiente: Superdesafío (antes de la presentación)

El equipo lo considera clave para la primera etapa. Al terminarlo y probarlo: push de la rama y PR.

- Al llegar a 0 HP (al vencer un desafío), se crea **un** Superdesafío con una tarea por **hábito activo** (`super_challenge_tasks`), sin plazo y sin Hojas ni XP (RN-DES-13, RN-HP-08).
- Completar todas las tareas → HP = 20 (ESC-23). La cancelación al recuperar HP por otra vía ya está (`cancelActiveSuperChallenge`, ESC-22).
- Pantalla Desafíos: tarjeta del Superdesafío con sus tareas.

## 3. Después de presentar (lunes 30)

1. **Pulido gráfico** (C-22): fuente pixel (*Press Start 2P*, OFL), iconos de las pestañas, corazones. Depende en parte de P-38.
2. **APK de prueba** (Fase 12, opcional): EAS Build.
3. Más tarde: Fase 2 (backend), Fase 11, cosméticos y avatar (resto de la Fase 10), recordatorios (P-47), música (P-60).

## 4. Cómo continuar en una sesión nueva de Claude Code

1. Abrir la terminal en la **raíz** del repositorio y ejecutar `claude` (carga `CLAUDE.md` y `.claude/rules/`).
2. Comprobar la rama: `git switch feature/animo-mini-mensajes`.
3. Para probar: en `app/`, `npx expo start -c` y escanear el QR con Expo Go (SDK 58). Sin la misma Wi-Fi: `npx expo start --tunnel`.

## 5. Si Expo Go falla al abrir

- `Cannot find native module 'ExpoSQLite'` → `Ctrl+C` y `npx expo start -c` (caché de Metro). Detalle en `ARCHITECTURE.md` §10.
- Desactivar la actualización automática de Expo Go en la Play Store antes de la entrega.
