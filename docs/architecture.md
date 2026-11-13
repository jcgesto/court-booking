# Arquitectura

Organización del código según DDD en NestJS. Este documento fija la estructura genérica; las entidades, agregados y casos de uso concretos se deciden al modelar cada contexto.

## Contextos

- El código se agrupa por **contexto** (bounded context): una parte del negocio con su propio lenguaje y modelo. Cada contexto es un módulo de Nest en `src/<contexto>/`.
- No se agrupa por tipo de fichero (todos los controladores juntos, todos los servicios juntos…).
- `src/shared/domain/` es el núcleo compartido: lo mínimo común a todos los contextos (clases base de agregado, objeto valor, evento de dominio…).
- `src/database/` es infraestructura técnica compartida (conexión con Drizzle); ver `docs/database.md`.

## Capas de un contexto

```
src/<contexto>/
  <contexto>.module.ts   ← cableado: qué adaptador se inyecta en cada puerto
  domain/                ← reglas de negocio: agregados, entidades, objetos valor, eventos, errores
  application/           ← casos de uso: orquestan el dominio
  infrastructure/        ← adaptadores de salida: persistencia, servicios externos
  presentation/          ← adaptadores de entrada: controladores HTTP, notificaciones externas, validación de la entrada
```

## Puertos y adaptadores

Es la forma de separar el negocio de la tecnología: el negocio dice **qué** necesita; la tecnología resuelve **cómo**.

### Puerto

- Una **interfaz** que define una capa interior (`domain` o `application`) para describir algo que necesita de fuera, **sin decir cómo se hace**. Por ejemplo, "guardar y recuperar un agregado" o "pedir algo a un servicio externo".
- Se expresa **en el lenguaje del dominio**: recibe y devuelve tipos propios, nunca tipos de una librería o de un proveedor.
- Las capas interiores solo conocen el puerto, nunca su implementación.
- Se diseña a partir de lo que el sistema necesita hoy, no para encajar con tecnologías o proveedores hipotéticos. Si un día cambia lo que hay detrás, el puerto puede cambiar: lo importante es que el cambio quede acotado al puerto, sus adaptadores y los casos de uso que lo usan.

### Adaptador

- La **implementación concreta** de un puerto con una tecnología (una base de datos, un servicio externo…). Traduce entre el lenguaje del dominio y el de esa tecnología.
- Por dentro se organiza como convenga: por ejemplo, una fachada que implementa el puerto delegando en servicios pequeños, uno por operación.
- Hay adaptadores en las dos direcciones:
  - **De salida**: el sistema pide algo hacia fuera (persistencia, servicios externos). Implementan un puerto. Viven en `infrastructure/`.
  - **De entrada**: algo de fuera llama al sistema (una petición HTTP, una notificación de un servicio externo). Traducen la llamada y ejecutan un caso de uso. Viven en `presentation/`.

### Cableado

- `<contexto>.module.ts` decide qué adaptador se inyecta en cada puerto.
- Cambiar de tecnología, o usar un adaptador falso en los tests, no toca el dominio ni los casos de uso.

### Para qué sirve

- Probar el dominio y los casos de uso sin base de datos ni servicios externos.
- Que los tipos y el vocabulario de las librerías y de los proveedores no se cuelen en el dominio.
- Tener en un solo sitio todo lo que depende de cada tecnología.

## Regla de dependencias

Las dependencias apuntan siempre hacia dentro:

```
presentation ──▶ application ──▶ domain ◀── infrastructure
```

| Capa | Puede importar de | No puede importar de |
| --- | --- | --- |
| **domain** | Nada salvo `shared/domain`. **Ni Nest, ni Drizzle, ni Stripe** | todo lo demás |
| **application** | `domain` y algo de Nest para la inyección (`@Injectable`) | `infrastructure`, `presentation` y librerías concretas (Drizzle, Stripe) |
| **infrastructure** | `domain` y `application` (implementa sus puertos) y librerías externas | `presentation` |
| **presentation** | `application` | `infrastructure`, y `domain` solo para tipos de errores o resultados |

### Comprobación automática (oxlint)

La regla se comprueba con `no-restricted-imports` en `.oxlintrc.json`, por carpetas (`src/*/domain/**`, `src/*/application/**`, etc.). Se aplica en `pnpm lint` y en el hook que lintea cada fichero editado.

| Capa | Importaciones que dan error |
| --- | --- |
| `domain` (y `shared/domain`) | carpetas `application`, `infrastructure`, `presentation` y `database`; paquetes `@nestjs/*`, `drizzle-orm`, `pg` y `stripe` |
| `application` | carpetas `infrastructure`, `presentation` y `database`; paquetes `drizzle-orm`, `pg` y `stripe` |
| `infrastructure` | carpeta `presentation` |
| `presentation` | carpetas `infrastructure` y `database`; paquetes `drizzle-orm`, `pg` y `stripe` |

- Las reglas reconocen las carpetas por el nombre de cada tramo de la ruta importada (`../application/…`, `../../database/…`). Una carpeta o fichero con otro nombre que lo contenga (por ejemplo `application-fee.ts`) no cuenta.
- También se bloquean los `import type` de esos paquetes, para que tampoco se filtren sus tipos.
- Comprobado con ficheros de prueba: se detectan las 20 importaciones prohibidas y ninguna de las permitidas.

**Lo que no comprueba** (queda a revisión):

- Que `presentation` use el dominio solo para tipos de errores o resultados.
- Que un contexto no importe el dominio de otro contexto.
- Un paquete nuevo de persistencia o de servicios externos: hay que añadirlo a la regla.

## Pendiente de decidir

- Dónde viven las consultas de solo lectura.
- Cómo se declaran los puertos en Nest (clase abstracta o `Symbol` + interfaz).
- Si los casos de uso implementan una interfaz común.
