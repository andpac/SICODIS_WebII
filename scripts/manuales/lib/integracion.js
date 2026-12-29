/**
 * Capítulo común «Marco de integración sobre la infraestructura de SICODIS»,
 * compartido por los manuales técnicos de las aplicaciones integradas
 * (Bitácora de Inversión Pública y Tablero PPI). Se parametriza por sistema.
 */
const T = require('./plantilla');
const { P, H1, H2, H3, VINETA, PASOS, NOTA, TABLA, CODIGO, ESPACIO, FIGURA } = T;

/**
 * @param {object} s  Datos del sistema:
 *  { nombre, corto, ruta, pool, carpeta, base, login, claveCadena, script, paquete,
 *    dirFrontend, precedencia[], dll, ancho, otro: { nombre, ruta } }
 */
function marcoIntegracion(s) {
  const A = s.ancho;
  const b = [];
  const add = (...x) => x.flat().forEach((y) => b.push(y));

  add(
    H1('Marco de integración sobre SICODIS'),
    P(`${s.nombre} no es un sistema aislado: se publica **dentro de la infraestructura de SICODIS** (Sistema de Información y Consulta de Distribuciones de Recursos) y reutiliza su dominio, su certificado, su servidor de aplicaciones IIS, su instancia de SQL Server y su esquema de protección de credenciales. Este capítulo describe ese marco común, que comparte con ${s.otro.nombre} (\`${s.otro.ruta}\`), y los ajustes que exige.`),
    H2('Qué significa integrarse a SICODIS', { salto: false }),
    TABLA(['Elemento de SICODIS', 'Cómo lo usa la integración'], [
      ['Dominio y certificado', `La aplicación queda en \`https://sicodis.dnp.gov.co${s.ruta}/\`: hereda el dominio y el certificado TLS del sitio padre. No requiere DNS ni certificado propios.`],
      ['Servidor de aplicaciones (IIS)', `Se registra como **aplicación anidada** \`${s.ruta.slice(1)}\` del sitio SICODIS, con su propio grupo de aplicaciones (\`${s.pool}\`) y carpeta física (\`${s.carpeta}\`). Se aísla del proceso del portal y se puede reciclar sin afectarlo.`],
      ['Motor de base de datos', `Usa la instancia SQL Server institucional: ${s.base}. Se conecta con un login dedicado de solo lectura (\`${s.login}\`).`],
      ['Protección de credenciales', 'Adopta el **esquema de cifrado de cadenas de conexión de SICODIS** (AES-128, valor en base64 en `appsettings.json`), de modo que la cadena no queda legible en los archivos de configuración.'],
      ['Estándar de despliegue', `Un script de PowerShell idempotente (\`${s.script}\`) que instala base de datos, aplicación y configuración de IIS, con modo de simulación (\`-WhatIf\`).`],
      ['Portal SICODIS (Angular)', 'No se modifica. La integración convive con su regla de reescritura de SPA, que se neutraliza dentro de la aplicación anidada (§ Reglas de reescritura heredadas).'],
    ], [3000, A - 3000]),
    ESPACIO(),
    ...FIGURA('d-int-infraestructura', 'Infraestructura compartida: aplicaciones anidadas en el sitio SICODIS y bases en la instancia SQL Server', A - 600, { altoMaxPx: 420 }),
  );

  add(
    H2('Hospedaje bajo subruta', { salto: true }),
    P(`Como aplicación anidada, todas las URL de la aplicación cuelgan de \`${s.ruta}\`. El módulo **AspNetCoreModuleV2** de IIS informa esa ruta base (\`PathBase\`) a ASP.NET Core, que la aplica sin configuración adicional. Tres decisiones del código hacen que funcione:`),
    TABLA(['Decisión', 'Por qué es necesaria'], [
      ['Rutas **relativas** en el frontend', `Una ruta absoluta (\`/api\`) bajo subruta apuntaría a \`https://sicodis.dnp.gov.co/api/…\`, fuera de la aplicación. El tablero resuelve sus recursos y su API contra la propia página (${s.resolucion}).`],
      [`Redirección \`${s.ruta}\` → \`${s.ruta}/\``, 'Sin la barra final, el navegador resuelve los recursos relativos contra la raíz del dominio: página sin estilos, mapa en blanco o tablero sin datos. Un middleware responde 301 hacia la versión con barra.'],
      ['Swagger con especificación relativa', '`SwaggerEndpoint("v1/swagger.json", …)`: con la ruta absoluta, Swagger UI pediría la especificación en la raíz del dominio.'],
      ['Variable `Rutas__Base`', `Permite reproducir la subruta **sin IIS** (desarrollo o contenedor) mediante \`app.UsePathBase()\`. En IIS no se define: la aporta el módulo.`],
    ], [3200, A - 3200]),
    ESPACIO(),
    CODIGO(
`# Reproducir el hospedaje en ${s.ruta} sin IIS (desarrollo)
Rutas__Base=${s.ruta} dotnet run --project ${s.proyecto}
# El tablero queda en http://localhost:5080${s.ruta}/`, A),
    H2('Reglas de reescritura heredadas del sitio padre'),
    P('SICODIS es una aplicación Angular (SPA) y, como toda SPA, tiene una regla de reescritura que envía al `index.html` cualquier URL que no corresponda a un archivo físico. En IIS, las reglas `<rewrite>` **se heredan** por la jerarquía de configuración y se evalúan en `RQ_BEGIN_REQUEST`, antes de que IIS elija el manejador de la aplicación anidada. Sin una contramedida, las peticiones a la API y a los recursos estáticos de la integración responderían con el `index.html` de SICODIS y **HTTP 200**.'),
    ...FIGURA('d-int-reescritura', 'Efecto de la regla de reescritura del sitio padre y su neutralización con <clear/>', A - 600, { altoMaxPx: 300 }),
    P('La consecuencia es especialmente peligrosa porque **no produce un error visible**: el cliente recibe HTML donde esperaba JSON. La corrección se incluye en el `web.config` de la aplicación, que el SDK completa al publicar:'),
    CODIGO(
`<configuration>
  <location path="." inheritInChildApplications="false">
    <system.webServer>
      <rewrite>
        <rules>
          <clear />   <!-- descarta las reglas heredadas de SICODIS -->
        </rules>
      </rewrite>
    </system.webServer>
  </location>
</configuration>`, A),
    NOTA([`Si al desplegar aparece **HTTP 500.19**, la sección \`rewrite\` está bloqueada en \`applicationHost.config\`. Se desbloquea con \`appcmd unlock config -section:system.webServer/rewrite\`, o el administrador del sitio padre excluye la ruta con la condición \`<add input="{REQUEST_URI}" pattern="^${s.ruta}" negate="true" />\`.`, 'El atributo `inheritInChildApplications="false"` del `web.config` generado **no basta**: evita que la configuración propia baje a aplicaciones hijas, no que la del padre suba.'], A, 'importante'),
  );

  add(
    H2('Cifrado de la cadena de conexión (esquema SICODIS)', { salto: true }),
    P('Para cumplir la norma de SICODIS de no dejar credenciales legibles en la configuración, la aplicación implementa el mismo esquema de cifrado de la plataforma (`Security/AesEncryptionHelper.cs`), de modo que el valor cifrado es intercambiable con el resto de sistemas que lo usan.'),
    ...FIGURA('d-int-cifrado', 'Generación del valor cifrado y su uso al arrancar la aplicación', A - 600, { altoMaxPx: 270 }),
    TABLA(['Parámetro', 'Valor'], [
      ['Algoritmo', 'AES-128 en modo CBC, relleno PKCS7'],
      ['Clave', 'Primeros 16 bytes del SHA-256 de la frase maestra de la plataforma'],
      ['Vector de inicialización', 'Aleatorio por cada cifrado; se antepone al texto cifrado'],
      ['Formato almacenado', '`base64( IV[16 bytes] ‖ texto cifrado )` en `SecureConfig:EncryptedConnection`'],
      ['Generación', `\`dotnet run --project ${s.proyecto} -- --cifrar "<cadena>"\` imprime el valor sin arrancar el servidor`],
    ], [3000, A - 3000]),
    H3('Precedencia al resolver la conexión'),
    ...PASOS(s.precedencia),
    NOTA(['La frase maestra está **fija en el código fuente**, igual que en SICODIS: el cifrado evita la lectura casual del archivo, pero no protege la cadena frente a quien tenga acceso al repositorio. Es ofuscación, no un secreto fuerte.', 'Recomendaciones: preferir **autenticación integrada de Windows** (cadena sin contraseña, con permisos a la identidad del grupo de aplicaciones) o un almacén de secretos; rotar la contraseña del login si el repositorio se comparte; y no versionar valores cifrados de producción. Este manual no reproduce la frase maestra ni valores cifrados.'], A, 'importante'),
  );

  add(
    H2('Despliegue estandarizado', { salto: true }),
    P(`El despliegue completo se ejecuta con \`deploy/${s.script}\` desde un paquete autocontenido: el servidor solo necesita IIS, el **ASP.NET Core 8 Hosting Bundle** y \`sqlcmd\`. No requiere el SDK de .NET, Python ni el driver ODBC, porque la aplicación viaja compilada y los datos como sentencias SQL.`),
    ...FIGURA('d-int-despliegue', `Fases del script ${s.script}`, A - 600, { altoMaxPx: 260 }),
    TABLA(['Parámetro', 'Valor por defecto', 'Uso'], s.parametros, [2500, 2700, A - 5200], { tam: 16 }),
    ESPACIO(),
    CODIGO(s.ejemploDeploy, A),
    H3('Requisito clave: Hosting Bundle, no Runtime'),
    P('De los instaladores de .NET 8 para Windows, **solo el Hosting Bundle** (`dotnet-hosting-8.x.x-win.exe`) registra el módulo `AspNetCoreModuleV2` en IIS. Los instaladores «.NET Runtime» y «ASP.NET Core Runtime» dejan `dotnet --list-runtimes` mostrando la versión correcta mientras IIS sigue sin poder hospedar la aplicación. Debe instalarse **después** de IIS y reiniciar el servicio (`net stop was /y` y `net start w3svc`).'),
    CODIGO(
`# ¿Está instalado el Hosting Bundle?
Test-Path 'C:\\Program Files\\IIS\\Asp.Net Core Module\\V2\\aspnetcorev2.dll'
# ¿IIS lo tiene cargado?
Get-WebGlobalModule | Where-Object Name -like 'AspNetCore*'`, A),
    H3('Grupo de aplicaciones'),
    TABLA(['Ajuste', 'Valor', 'Nota'], [
      ['Versión de .NET CLR', '**Sin código administrado**', 'IIS solo hospeda el proceso de .NET; con otro valor la respuesta es 502.5'],
      ['Modo de canalización', 'Integrada', '—'],
      ['Identidad', '`ApplicationPoolIdentity`', `Requiere lectura sobre la carpeta: \`icacls "${s.carpeta}" /grant "IIS AppPool\\${s.pool}:(OI)(CI)RX"\``],
      ['Modelo de hospedaje', 'In-process', 'Kestrel corre dentro del proceso de IIS (`hostingModel="inprocess"`)'],
    ], [2600, 2600, A - 5200], { tam: 16 }),
  );
  return b;
}

module.exports = { marcoIntegracion };
