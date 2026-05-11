declare module 'sql.js' {
  export interface SqlJsConfig {
    locateFile?: (file: string) => string;
  }

  const initSqlJs: (config?: SqlJsConfig) => Promise<unknown>;
  export default initSqlJs;
}
