# NeoTENS — Simulador 3D de Neonatología

Simulador interactivo en primera persona del trabajo de una **TENS de Neonatología**, construido con **Three.js + three-mesh-bvh + Vite** y estética pictórica *cel-shaded gouache* estilo Studio Ghibli / *Summer World*.

## Características
- **Unidad cerrada de Neonatología en 3D** con cielo *Summer World* visible a través de los ventanales en **Turno de Día (08:00)** y **Turno de Noche (20:00)**.
- **Incubadoras reales estilizadas**: **Dräger Isolette 8000**, **Dräger Caleo** y cuna acrílica, más monitores multiparámetro vivos, bolsas de reanimación (Ambu), bomba de gastroclisis, estación central de enfermería, clínica de medicamentos, bandeja de exámenes, lavamanos, carro de insumos y rincón de desayuno.
- **18 funciones reales del turno** con eventos dinámicos (llanto de bebés, desaturación con alarma de monitor y cambio de sábanas por vómito post-alimentación).
- **Controles ergonómicos para PC y celular** (joystick táctil en mano derecha por defecto para caminar y girar con un solo pulgar, intercambiable a izquierda).

## Desarrollo local
```bash
npm install
npm run dev
```

## Build de producción (Vercel)
```bash
npm run build
```
