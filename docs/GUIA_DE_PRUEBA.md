# The Life Game · Guía para probar la app (Entrega 1)

**Equipo TechPhic:** Juan José López, David Pachón y Dylan Arredondo · 30 de noviembre de 2026
**Repositorio (público):** https://github.com/JLowZ/The-Life-Game

The Life Game es una app **Android** de gestión de hábitos con mecánicas RPG:
- **Recompensas:** cada hábito cumplido da **Hojas de mate** (la moneda) y **XP** (los niveles).
- **Vidas:** los incumplimientos generan **Desafíos** y, si vencen, cuestan vidas (**HP**, 10 corazones).
- **Mapa:** un calendario muestra cómo fue cada jornada.

---

## 1. Qué necesita

- Un teléfono **Android**.
- **No necesita servidor ni Internet.** En esta entrega la app funciona sola en el teléfono, con su propia base de datos (SQLite). Las cuentas se crean y se guardan en el propio dispositivo.

## 2. Cómo instalarla

### Opción A: APK (recomendada)

1. Copie `TheLifeGame.apk` al teléfono, o descárguelo del enlace de la entrega.
2. Ábralo. Si Android lo pide, permita **"instalar apps de origen desconocido"** para el navegador o el gestor de archivos.
3. Abra **The Life Game**.

### Opción B: Expo Go (desde el código fuente)

Requiere un PC con **Node.js 24** y el teléfono en la **misma red Wi-Fi**.

1. Instale **Expo Go** (SDK 58) desde la Play Store.
2. En el PC:
   ```bash
   cd app
   npm install
   npx expo start
   ```
3. Escanee el código QR con Expo Go.
   - Sin la misma red Wi-Fi, use `npx expo start --tunnel`.

---

## 3. Recorrido de prueba (unos 15 minutos)

### 3.1 Registro e inicio de sesión
1. **Crear cuenta:** nombre de usuario, correo y contraseña de al menos 6 caracteres. Hay que aceptar el aviso de privacidad.
2. **Onboarding:**
   - escriba un **propósito personal** (por ejemplo, "Ser constante");
   - añada una o más **metas**, cada una con su categoría.
3. Para probar el inicio de sesión:
   - cierre la sesión en **Ajustes** (el engranaje de arriba);
   - vuelva a entrar con el **usuario o el correo** y la contraseña.

> **HUD** (siempre arriba): corazones (HP), nivel y barra de XP, Hojas de mate y racha de días perfectos.

### 3.2 Crear hábitos y asignarlos a días (pestaña **Mapa**)
1. Pulse **"+ Nuevo"** y cree un hábito, por ejemplo "Leer 10 páginas". Cada hábito tiene:
   - categoría;
   - cantidad y unidad medibles;
   - Hojas de mate al cumplirlo (0 a 30, de 5 en 5);
   - dificultad (XP, hasta 50).
2. Elija los días de la semana. La tabla del Mapa permite cambiar los días con las casillas.
3. Cree al menos **dos o tres hábitos** para hoy.

### 3.3 Misiones del día (pestaña **Inicio**)
1. **Estado de ánimo:** elija cómo se siente, desde "¡Me siento genial!" hasta "Me siento triste".
   - El mensaje de apertura cambia según el ánimo y las categorías de los hábitos.
   - Con ánimo bajo, los desafíos de hoy pasan a **mini desafío** (más pequeño).
2. Marque un hábito como **Cumplido**:
   - suben las Hojas y la XP del HUD;
   - durante **10 segundos** aparece **"Deshacer"**, que lo revierte todo.
3. Marque otro como **No cumplido**: se crea un **Desafío** (pestaña Desafíos).
4. **Misiones secundarias:**
   - pulse **"+ Nueva misión secundaria"**, acepte la sugerencia o edítela, y complétela;
   - cada una da **+20 Hojas y +20 XP**;
   - hay un máximo de 3 por jornada.

### 3.4 Desafíos (pestaña **Desafíos**)
- **Desafío por incumplimiento:**
  - es la mitad de la cantidad del hábito;
  - tiene **72 horas** de plazo, con cuenta atrás visible;
  - al completarlo da la mitad de las Hojas y el 20 % de la XP del hábito;
  - **no** cambia el resultado de la jornada.
- **Mini desafío** (con ánimo bajo):
  - es el 10 % de la cantidad;
  - se puede **rechazar**, **pasar al normal** o **deshacer el rechazo**.
- **Si un desafío vence sin completarse:**
  - se pierde **medio corazón**;
  - aparece un **desafío de recuperación** que lo devuelve al completarlo.
- **Con 0 vidas** se bloquean programar, marcar hábitos, misiones y canjes. Para recuperarse se usan los desafíos de recuperación.

### 3.5 Tienda (pestaña **Tienda**)
1. Cree una **recompensa real**, por ejemplo "Ver una película" (cuesta 20 Hojas como mínimo).
2. **Canjéela** con las Hojas ganadas. El saldo nunca puede quedar negativo.

### 3.6 Día Finalizado y Mapa
1. En Inicio, pulse **"Día Finalizado"**:
   - los hábitos pendientes pasan a incumplidos (y generan desafíos);
   - se muestra el resumen del día con su clasificación.
2. **"Deshacer Día Finalizado"** reabre la jornada hasta las 04:00. No se puede si ya se completó un desafío de esa jornada.
3. **Si no se pulsa**, la jornada se **cierra sola a las 04:00**. La app lo procesa al abrirse, aunque haya estado cerrada varios días.
4. En el **Mapa**, cada día cerrado muestra su color, su porcentaje y el ánimo:

   | Clasificación | Hábitos cumplidos |
   |---|---|
   | Perfecto | 100 % |
   | Muy bueno | 85 % o más |
   | Parcial | 40 % o más |
   | Crítico | menos del 40 % |
   | Sin actividades | ningún hábito programado |

---

## 4. Lo que depende del tiempo y cómo se comprobó

Algunas reglas tardan horas o días en verse en el teléfono. Por ejemplo:
- el vencimiento de un desafío (72 h);
- la gracia de 12 h si la app estuvo cerrada;
- el cierre automático de las 04:00;
- la pérdida de vidas.

Por eso están cubiertas por **240 pruebas automáticas** que controlan el reloj. Para ejecutarlas:

```bash
cd app
npm install
npx jest              # 240 pruebas
npx tsc --noEmit      # tipos sin errores
npx expo lint         # estilo sin errores
```

Las pruebas usan un SQLite real en memoria y comprueban también que nunca hay **dobles recompensas ni dobles pérdidas**: cada operación crítica se ejecuta dos veces.

## 5. Base de datos

- **En el teléfono:** SQLite, 17 tablas (`docs/schema/sqlite_v1.sql`, migraciones en `app/src/database/migrations/`).
- **Para el servidor (Fase 2):** la misma estructura en MySQL / MariaDB (`docs/schema/mysql_v1.sql`).
  - Se importa en **phpMyAdmin → Importar**.
  - Crea la base `the_life_game` con las categorías y un usuario de ejemplo con dos jornadas.
  - Ese usuario **no** sirve para entrar en la app.

## 6. Alcance de esta entrega

| Incluido | Para entregas siguientes |
|---|---|
| Registro e inicio de sesión (locales) | Backend Express + MySQL y respaldo en el servidor |
| Hábitos medibles por categorías, asignados a días | Superdesafío (al llegar a 0 vidas) |
| HUD: HP, XP y nivel, Hojas de mate, racha | Avatar personalizable y cosméticos |
| Recompensas por hábitos, deshacer en 10 s | Pulido gráfico pixel art (fuente, iconos) |
| Desafíos por incumplimiento, mini desafío y recuperación | Recordatorios y música |
| Misiones secundarias | |
| Mapa con clasificación diaria y cierre automático | |
| Estado de ánimo con mensajes por categoría | |
| Tienda de recompensas reales | |

**Tecnologías:**
- Expo SDK 58 y React Native con TypeScript;
- Expo Router y Zustand;
- expo-sqlite;
- Jest para las pruebas.
