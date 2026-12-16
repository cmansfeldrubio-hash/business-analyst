# E20 · Situaciones excepcionales transversales

Lo que puede ocurrir en cualquier modo y no quedó cubierto por otra épica (§22). Las demás EX están
asignadas a su épica: EX-1 (E10), EX-2 (E02), EX-3 (E15), EX-4 (E07), EX-5 y EX-12 (E03), EX-7 y
EX-8 (E18) y EX-10 (E09). EX-6 está excluido (ADR 0002).

### E20-T01 · Fuera de alcance y errores propios

- estado: pendiente
- depende: E05-T03, E09-T04
- spec: §22, §1.2
- aceptacion: —
- flujos: EX-9, EX-11
- entrega: src/backend/excepciones.ts

Pedidos de diseño técnico o construcción se declaran fuera de alcance, registrando la restricción o
requisito que revelen. Un error del propio agente se reconoce y se corrige con historial; si tocó
algo confirmado o publicado, abre una SC y se lo indica al usuario.

Hecho cuando:

- "Elige la base de datos" queda fuera de alcance y, si revela una restricción, se registra (EX-9).
- Un elemento mal registrado se corrige sin borrar y con aviso cuando corresponde (EX-11).
