export type SourceAction = "keep" | "move" | "delete";
export type ConversionEngine = "auto" | "pandoc" | "built-in";

export interface ConverterSettings {
  addHorizontalRules: boolean;
  pageLabelStyle: "plain" | "bold" | "comment";
  sourceAction: SourceAction;
  writeMetadata: boolean;
  overwriteExisting: boolean;
  openAfterConversion: boolean;
  confirmBeforeDelete: boolean;
  conversionEngine: ConversionEngine;
  pandocPath: string;
}

export interface BookMetadata {
  title: string;
  creators: string[];
  language?: string;
  identifier?: string;
  publisher?: string;
}

export interface ConvertedAsset {
  outputName: string;
  mediaType: string;
  data: ArrayBuffer;
}

export interface ConversionWarning {
  code: "generated-pages" | "missing-resource" | "unsupported-encryption";
  message: string;
}

export interface ConversionResult {
  markdown: string;
  metadata: BookMetadata;
  assets: ConvertedAsset[];
  pageCount: number;
  usedSemanticPageNumbers: boolean;
  warnings: ConversionWarning[];
}
