import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Header,
  Footer,
  AlignmentType,
  BorderStyle,
  Table,
  TableRow,
  TableCell,
  WidthType,
  VerticalAlign,
  ImageRun,
  PageNumber,
  NumberFormat,
} from "docx";
import { saveAs } from "file-saver";
import { Buffer } from 'buffer';
import { ELEMENTAL_LOGO_BASE64 } from "./assets";

export async function exportToWord(project: any, items: any[], mode: 'full' | 'summarized' | 'industrializado' = 'full', partidasMap?: Map<string, any>) {
  // Load logo as base64
  let logoData: Buffer | null = null;
  try {
    const base64Content = ELEMENTAL_LOGO_BASE64.split(",")[1];
    logoData = Buffer.from(base64Content, "base64");
  } catch (e) {
    console.error("Error loading logo for Word:", e);
  }

  const isSummarized = mode === 'summarized';
  const isIndustrializado = mode === 'industrializado';

  const docTitle = isIndustrializado 
    ? "Listado de Componentes Industrializados" 
    : `Especificaciones Técnicas${isSummarized ? " (Resumidas)" : ""}`;

  let sections: any[] = [];

  if (isIndustrializado) {
    // Component List Mode
    const componentes = project?.componentesIndustrializados || [];
    
    sections = [
      {
        properties: {
          page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } },
        },
        headers: { default: createHeader(project, logoData, "Estándar NCh 1156") },
        footers: { default: createFooter() },
        children: [
          new Paragraph({
            spacing: { after: 400 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" } },
            children: [
              new TextRun({ text: "LISTADO DE COMPONENTES INDUSTRIALIZADOS", bold: true, size: 28, font: "Helvetica" }),
            ],
          }),
          new Paragraph({
            spacing: { after: 300 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "E5E5E5" } },
            children: [
              new TextRun({ text: "CI - COMPONENTES INDUSTRIALIZADOS", bold: true, size: 20, font: "Helvetica" }),
            ],
          }),
          ...componentes.length === 0 
            ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 800 }, children: [new TextRun({ text: "No hay componentes industrializados creados para este proyecto.", color: "888888", size: 20 })] })]
            : componentes.map((ci: any) => {
                const ciItems = (items || []).filter((item: any) => (item.componentIds || []).includes(ci.id));

                return [
                  new Table({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    borders: { top: {style: BorderStyle.NONE}, bottom: {style: BorderStyle.NONE}, left: {style: BorderStyle.NONE}, right: {style: BorderStyle.NONE}, insideHorizontal: {style: BorderStyle.NONE}, insideVertical: {style: BorderStyle.NONE} },
                    rows: [
                      new TableRow({
                        children: [
                          new TableCell({
                            width: { size: 15, type: WidthType.PERCENTAGE },
                            children: [new Paragraph({ children: [new TextRun({ text: ci.code, bold: true, size: 24, font: "Helvetica" })] })],
                          }),
                          new TableCell({
                            width: { size: 85, type: WidthType.PERCENTAGE },
                            children: [
                              new Paragraph({ children: [new TextRun({ text: ci.title.toUpperCase(), bold: true, size: 24, font: "Helvetica" })] }),
                              new Paragraph({ children: [new TextRun({ text: ci.type.toUpperCase(), size: 14, color: "FFFFFF", shading: { fill: "000000" } })] }),
                              ci.description ? new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: ci.description, italics: true, size: 20, color: "666666" })] }) : new Paragraph({ children: [] }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                  new Paragraph({ spacing: { before: 200 } }),
                  ...ciItems.map((item: any) => {
                    const pData = partidasMap?.get(item.partidaId) || item.data;
                    const flags = [];
                    if (item.supply) flags.push("SUMINISTRO");
                    if (item.install) flags.push("INSTALACIÓN");

                    return [
                      new Table({
                        indent: { size: 800, type: WidthType.DXA },
                        width: { size: 90, type: WidthType.PERCENTAGE },
                        borders: { top: {style: BorderStyle.NONE}, bottom: {style: BorderStyle.NONE}, left: {style: BorderStyle.NONE}, right: {style: BorderStyle.NONE}, insideHorizontal: {style: BorderStyle.NONE}, insideVertical: {style: BorderStyle.NONE} },
                        rows: [
                          new TableRow({
                            children: [
                              new TableCell({
                                width: { size: 15, type: WidthType.PERCENTAGE },
                                children: [new Paragraph({ children: [new TextRun({ text: pData.code, bold: true, size: 18, font: "Helvetica" })] })],
                              }),
                              new TableCell({
                                width: { size: 85, type: WidthType.PERCENTAGE },
                                children: [
                                  new Paragraph({ children: [new TextRun({ text: pData.name.toUpperCase(), bold: true, size: 18, font: "Helvetica" })] }),
                                  item.customText ? new Paragraph({ children: [new TextRun({ text: item.customText, italics: true, color: "666666", size: 16 })] }) : new Paragraph({ children: [] }),
                                  flags.length > 0 ? new Paragraph({
                                    spacing: { before: 60 },
                                    children: [new TextRun({ text: flags.join(" / "), bold: true, size: 14, color: "888888" })]
                                  }) : new Paragraph({ children: [] }),
                                ],
                              }),
                            ],
                          }),
                        ],
                      }),
                      new Paragraph({ spacing: { after: 100 } })
                    ];
                  }).flat(),
                  new Paragraph({ spacing: { after: 400 } }),
                ];
              }).flat()
        ],
      }
    ];
  } else {
    // EETT Mode
    sections = [
      {
        properties: {
          page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } },
        },
        headers: { default: createHeader(project, logoData, `Especificaciones Técnicas\nEstándar NCh 1156${isSummarized ? " (Resumidas)" : ""}`) },
        footers: { default: createFooter() },
        children: items.map((item) => {
          const isTitulo = item.data.level <= 3;
          const level = item.data.level;
          
          const content = [];
          
          content.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: { top: {style: BorderStyle.NONE}, bottom: {style: BorderStyle.NONE}, left: {style: BorderStyle.NONE}, right: {style: BorderStyle.NONE}, insideHorizontal: {style: BorderStyle.NONE}, insideVertical: {style: BorderStyle.NONE} },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 15, type: WidthType.PERCENTAGE },
                      shading: { fill: level === 1 ? "1A1A1A" : (level === 2 ? "9A9A9A" : "FFFFFF") },
                      children: [
                        new Paragraph({
                          children: [new TextRun({ text: item.data.code, bold: isTitulo, color: level === 1 ? "FFFFFF" : "000000", font: "Helvetica", size: 20 })],
                        }),
                      ],
                    }),
                    new TableCell({
                      width: { size: 85, type: WidthType.PERCENTAGE },
                      shading: { fill: level === 1 ? "1A1A1A" : (level === 2 ? "9A9A9A" : "FFFFFF") },
                      children: [
                         new Paragraph({
                          children: [new TextRun({ text: item.data.name.toUpperCase(), bold: isTitulo, color: level === 1 ? "FFFFFF" : "000000", font: "Helvetica", size: 20 })],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            })
          );

          if (item.customText) {
            content.push(
              new Paragraph({
                indent: { left: 1000 },
                spacing: { before: 100, after: 100 },
                children: [
                  new TextRun({ text: item.customText, bold: true, size: 20, font: "Helvetica", color: "1A1A1A" }),
                ],
              })
            );
          }

          if (!isSummarized && item.specification) {
            const paragraphs = item.specification.split("\n");
            paragraphs.forEach((pText: string) => {
              if (pText.trim()) {
                content.push(
                  new Paragraph({
                    indent: { left: 1000 },
                    spacing: { after: 120 },
                    alignment: AlignmentType.JUSTIFIED,
                    children: [
                      new TextRun({ text: pText, size: 20, font: "Helvetica", color: "323232" }),
                    ],
                  })
                );
              }
            });
          }

          content.push(new Paragraph({ children: [] }));
          return content;
        }).flat(),
      }
    ];
  }

  const doc = new Document({ sections });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${project.title.replace(/\s+/g, "_")}_${mode}.docx`);
}

function createHeader(project: any, logoData: Buffer | null, subTitle: string) {
  return new Header({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: {style: BorderStyle.NONE}, bottom: {style: BorderStyle.NONE}, left: {style: BorderStyle.NONE}, right: {style: BorderStyle.NONE}, insideHorizontal: {style: BorderStyle.NONE}, insideVertical: {style: BorderStyle.NONE} },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    children: [
                      logoData ? new ImageRun({ data: logoData, transformation: { width: 102.6, height: 10.0 }, type: "jpg" } as any) : new TextRun({ text: "ELEMENTAL", bold: true, size: 24, font: "Helvetica", color: "1A1A1A" }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [new TextRun({ text: project.title.toUpperCase(), bold: true, size: 20, font: "Helvetica", color: "1A1A1A" })],
                  }),
                  ...subTitle.split('\n').map(line => new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [new TextRun({ text: line, size: 16, font: "Helvetica", color: "666666" })],
                  })),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function createFooter() {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        border: { top: { style: BorderStyle.SINGLE, size: 1, color: "D1D1CF" } },
        children: [
          new TextRun({ children: ["Página ", PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES], size: 16, font: "Helvetica", color: "888888" }),
        ],
      }),
    ],
  });
}
