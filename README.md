# Salud123 · Prototipo Web de Salud Ocupacional (MSP Ecuador)

Prototipo funcional de plataforma de salud ocupacional y exámenes médicos por empresa, alineado al **Acuerdo Ministerial Nro. 00025-2025 (FEMO)** del Ministerio de Salud Pública del Ecuador y a la **LOPDP**.

## Ejecución rápida

```bash
npm install
npm run dev
```

Abre la URL local que muestre Vite (por defecto `http://127.0.0.1:5173`).

## Limpieza automática y control de datos demo

- Los datos iniciales vienen precargados localmente (`src/domain/seedData.ts`), sin requerir backend ni base de datos.
- **Limpieza automática al reiniciar servicio:** Cada vez que detienes y vuelves a iniciar `npm run dev`, se genera un nuevo token de arranque (`__SERVER_BOOT_ID__`) que restaura automáticamente los datos iniciales limpios.
- Desde el botón **Datos Demo** en la barra superior puedes:
  - Activar o desactivar la limpieza automática al reiniciar `npm run dev`.
  - **Restaurar datos demo iniciales** en 1 clic.
  - **Eliminar nóminas, exámenes y fichas (cero)** para demostrar cargas desde cero conservando empresas, catálogo y roles.

## Cuentas demo y Roles (RBAC)

| Rol | Correo | Contraseña | Alcance |
| --- | --- | --- | --- |
| **Superadministrador** | `superadmin@salud123.ec` | `admin123` | Todas las empresas, catálogos, roles y auditoría |
| **Médico Ocupacional** | `dra.morales@salud123.ec` | `medico123` | Historia clínica, fichas FEMO (Ingreso/Periódico/Reintegro/Retiro), CIE-10 y emisión automática del Certificado de Aptitud |
| **Laboratorio y Enfermería** | `lab@salud123.ec` | `lab123` | Signos vitales, carga de resultados de exámenes y derivación a médico |
| **Admin de Empresa (Pacífico Alimentos)** | `rrhh@pacificoalimentos.ec` | `empresa123` | Subir nómina (.xlsx/.csv), baterías de exámenes y descarga de certificados de su empresa (sin acceso a historia clínica confidencial) |
| **Admin de Empresa (Logística Andina)** | `sso@logisticaandina.ec` | `empresa123` | Aislamiento multi-empresa para Logística Andina Cía. Ltda. |
| **Auditor SSO / Cumplimiento** | `auditor@salud123.ec` | `auditor123` | Reportes estadísticos anonimizados MSP/MDT y bitácora de auditoría |
| **Portal Colaborador** | Cédula (ej. `1312456789`) | — | Consulta de citas, indicaciones de preparación (ayuno) y descarga de Certificado de Aptitud |
