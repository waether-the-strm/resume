/** The colours of a code sample, as a TextMate theme whose roles are `ui-code` tokens. */
export declare const codeTheme: {
  name: string
  type: "light" | "dark"
  colors: Record<string, string>
  tokenColors: { scope?: string[]; settings: Record<string, string> }[]
}
