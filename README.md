# 🏥 Salud123 — Plataforma de Salud Ocupacional, Firma Digital `.p12` & OCR Clínico

![React 19](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript_5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Tesseract OCR](https://img.shields.io/badge/Tesseract.js_OCR-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Cryptography](https://img.shields.io/badge/Firma_Electrónica_P12_(Node--Forge)-009688?style=for-the-badge)

Sistema integral de **Medicina y Salud Ocupacional** diseñado para la gestión clínica de empresas y colaboradores, evaluación automatizada de fichas médicas ocupacionales (**FEMO**), digitalización de exámenes de laboratorio mediante **Reconocimiento Óptico de Caracteres (OCR)** y emisión de certificados de aptitud médica con **Firma Electrónica Criptográfica (`.p12 / PKCS#12`)** y validación por **Código QR**.

---

## ✨ Innovaciones Técnicas y Módulos del Sistema

- **🔐 Firma Electrónica Criptográfica `.p12` y Generación de PDF (`p12PdfSigner.ts`, `CertificateModal.tsx`):**
  - Procesamiento nativo en navegador de certificados digitales **PKCS#12 (`.p12`)** utilizando `node-forge` para extraer claves criptográficas y metadatos del médico firmante.
  - Estampado de firma electrónica, sello visual (`DoctorSignatureBox.tsx`) y código **QR de verificación (`qrcode`)** incrustado directamente sobre documentos PDF generados con `pdf-lib`.
  - Portal público de verificación de autenticidad de firmas (`SignatureVerificationPage.tsx`).
- **🔬 Escáner OCR de Resultados de Laboratorio (`labImageScanner.ts`, `LabResultsView.tsx`):**
  - Motor de visión artificial con **Tesseract.js 7** que extrae automáticamente parámetros clínicos y biométricos desde imágenes o capturas de exámenes de laboratorio, evaluando valores fuera de rango (`examEvaluator.ts`).
- **📋 Historia Clínica Ocupacional & Formato FEMO (`ClinicalHistoryView.tsx`, `FemoFormModal.tsx`, `FemoPrintModal.tsx`):**
  - Gestión completa del expediente médico ocupacional (Pre-empleo, Periódico, Reintegro, Retiro) con diseño de impresión optimizado en formato A4 estandarizado.
- **📊 Importación Masiva de Nóminas Excel & Portal del Colaborador (`payrollParser.ts`, `PayrollView.tsx`, `CollaboratorPortal.tsx`):**
  - Carga y validación de plantillas corporativas en Excel (`read-excel-file`) para alta masiva de trabajadores por empresa (`CompaniesView.tsx`, `CompanyExamsView.tsx`).
- **🛡️ Auditoría y Cumplimiento Normativo (`AuditComplianceView.tsx`, `UsersRolesView.tsx`):**
  - Trazabilidad de emisiones, control de acceso basado en roles (Médico Ocupacional, Laboratorio, RRHH Empresa, Colaborador, Administrador) y métricas ejecutivas (`DashboardView.tsx`).

---

## 🏗️ Diagrama de Flujo Clínico & Arquitectura DDD

```mermaid
flowchart LR
    HR["RRHH Empresa (Excel Nómina)"] --> PARSER["payrollParser.ts (read-excel-file)"]
    LAB["Imagen de Laboratorio"] --> OCR["labImageScanner.ts (Tesseract.js WASM)"]
    OCR --> EVAL["examEvaluator.ts (Reglas Clínicas)"]
    PARSER --> FEMO["Historia Clínica & FEMO A4"]
    EVAL --> FEMO
    subgraph Crypto["Emisión & Verificación Documental"]
        FEMO --> SIGN["p12PdfSigner.ts (node-forge PKCS#12 + pdf-lib)"]
        SIGN --> PDF["Certificado PDF Firmado + Código QR"]
        PDF --> VER["SignatureVerificationPage (Validación Pública)"]
    end
```

```text
src/
├── domain/
│   ├── examEvaluator.ts              # Motor de reglas médicas y evaluación de rangos clínicos
│   ├── catalogs.ts & types.ts        # Modelos de dominio, CIE-10, perfiles de riesgo y protocolos
│   └── seedData.ts                   # Datos clínicos demostrativos
├── features/
│   ├── clinical/                     # Historia clínica y formularios/impresión FEMO A4
│   ├── certificates/                 # Emisión de Certificados de Aptitud, Firma y Verificación QR
│   ├── lab/                          # Gestión de laboratorio e integración con escáner OCR
│   ├── companies/ & exams/           # Gestión B2B de empresas clientes y baterías de exámenes
│   ├── payroll/                      # Importador masivo de nóminas desde Excel
│   ├── collaborator/                 # Portal de autogestión para el trabajador
│   └── audit/ & admin/               # Cumplimiento legal, trazabilidad y seguridad RBAC
└── infrastructure/
    ├── p12PdfSigner.ts               # Motor criptográfico PKCS#12 (node-forge + pdf-lib)
    ├── labImageScanner.ts            # Procesamiento OCR de imágenes médicas (Tesseract.js)
    └── payrollParser.ts              # Parser de hojas de cálculo Excel
```

---

## 🛠️ Stack Tecnológico

- **Core:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4
- **Criptografía & PDF:** `node-forge` (PKCS#12 / X.509), `pdf-lib`, `qrcode`
- **IA / OCR & Datos:** `tesseract.js` v7 (OCR en WebAssembly), `read-excel-file`
- **UI:** Lucide React Icons

---

## 🚀 Instalación y Ejecución Local

```bash
git clone https://github.com/lenekerc98/prototipo_salud.git
cd prototipo_salud

npm install
npm run dev
```

---

## 👨‍💻 Autor

**Ing. Leneker Neil Cedeño Zambrano**  
*Ingeniero de Software — Full-Stack Developer*  
[LinkedIn](https://www.linkedin.com/in/lenekerc98/) • [GitHub](https://github.com/lenekerc98)
