import React from 'react';
import { Page, Text, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer';
import { ELEMENTAL_LOGO_BASE64 } from '../lib/assets';

// Register fonts
// We use standard PDF fonts (Helvetica) which look like Arial
// No need for Font.register for standard fonts

// Disable hyphenation
Font.registerHyphenationCallback(word => [word]);

// Styles
const styles = StyleSheet.create({
  page: {
    paddingTop: 54, // Reduced from 72
    paddingBottom: 72,
    paddingLeft: 54,
    paddingRight: 54,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#1A1A1A',
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start', // Top align
    borderBottomWidth: 0,
    paddingBottom: 6,
    marginBottom: 15,
    opacity: 0.5, // 50% gray/opacity for the whole header
  },
  logo: {
    height: 10,
    width: 102.6,
    objectFit: 'contain',
  },
  logoPlaceholder: {
    fontSize: 18,
    fontWeight: 900,
    textTransform: 'uppercase',
  },
  headerRight: {
    textAlign: 'right',
    alignItems: 'flex-end',
    flex: 1,
  },
  projectTitle: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: '#1A1A1A',
    textAlign: 'right',
    marginBottom: 2,
  },
  docType: {
    fontSize: 7.5, // Equivalent to UI's text-[10px] (10 * 0.75)
    color: '#666',
    fontFamily: 'Helvetica',
    marginTop: 1,
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 54,
    right: 54,
    borderTopWidth: 0,
    paddingTop: 6,
    flexDirection: 'row',
    justifyContent: 'flex-end', // Aligned to the right
    fontSize: 8,
    fontFamily: 'Helvetica',
    color: '#888',
  },
  content: {
    flex: 1,
  },
  titleSection: {
    marginBottom: 20,
    paddingBottom: 8,
  },
  mainTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: '#000',
  },
  itemContainer: {
    marginBottom: 0,
    paddingVertical: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '100%',
  },
  itemCode: {
    width: 75, // 100px * 0.75
    fontFamily: 'Helvetica',
    fontSize: 10,
    flexShrink: 0,
    paddingLeft: 3, // 4px * 0.75
    paddingTop: 4,
    color: '#000000',
  },
  itemCodeBold: {
    width: 75,
    fontFamily: 'Helvetica',
    fontSize: 10,
    fontWeight: 700,
    flexShrink: 0,
    paddingLeft: 3,
    paddingTop: 4,
    color: '#000000',
  },
  gap: {
    width: 18, // gap-6 (24px) * 0.75
  },
  itemTextContainer: {
    flex: 1,
  },
  itemName: {
    fontSize: 10,
    fontWeight: 400,
    textTransform: 'uppercase',
    paddingTop: 4,
    minHeight: 18,
    color: '#000000',
  },
  itemNameBold: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: 'uppercase',
    paddingTop: 4,
    minHeight: 18,
    color: '#000000',
  },
  unitAndIndus: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: 8,
    paddingTop: 4,
  },
  unit: {
    fontFamily: 'Helvetica',
    fontSize: 7.5, // 10px
    color: '#666',
    width: 36, // 48px
    textAlign: 'right',
  },
  industrializado: {
    fontSize: 6.75,
    fontWeight: 700,
    paddingVertical: 1.5,
    width: 60,
    backgroundColor: '#1A1A1A',
    color: '#FFFFFF',
    borderRadius: 1,
    textAlign: 'center',
  },
  tradicional: {
    fontSize: 6.75,
    fontWeight: 700,
    paddingVertical: 1.5,
    borderWidth: 0.5,
    borderColor: '#D1D1CF',
    color: '#888',
    width: 60,
    textAlign: 'center',
    borderRadius: 1,
  },
  ciTag: {
    fontSize: 6.5,
    fontWeight: 700,
    paddingVertical: 1.5,
    paddingHorizontal: 3,
    backgroundColor: '#FAF9F6',
    borderWidth: 0.5,
    borderColor: '#EDEDED',
    color: '#1A1A1A',
    borderRadius: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cubeIcon: {
    width: 5,
    height: 5,
    borderWidth: 0.8,
    borderColor: '#AAA',
    marginRight: 2,
  },
  customText: {
    fontSize: 10,
    color: '#323232',
    fontWeight: 700,
    marginTop: 0,
    marginBottom: 4,
    minHeight: 14,
  },
  specification: {
    fontSize: 10,
    color: '#323232',
    marginTop: 0,
    marginBottom: 8,
    textAlign: 'justify',
    lineHeight: 1.45,
  }
});

const formatUnit = (unit: string) => {
  if (!unit) return "-";
  let formatted = unit.toLowerCase();
  const rules: { [key: string]: string } = {
    m2: "m²",
    m3: "m³",
  };
  return rules[formatted] || formatted;
};

export const EspecificacionesPDF = ({ project, items, paperSize, isSummarized = false }: any) => {
  const size = paperSize || 'A4';

  return (
    <Document>
      <Page size={size} style={styles.page}>
        {/* Header */}
        <View style={styles.header} fixed>
          <View>
            <Image src={ELEMENTAL_LOGO_BASE64} style={styles.logo} />
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.projectTitle}>{project?.title || "PROYECTO"}</Text>
            <Text style={styles.docType}>Especificaciones Técnicas{"\n"}Estándar NCh 1156{isSummarized ? " (Resumidas)" : ""}</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {(() => {
            const idFrequency = (items || []).reduce(
              (acc: any, item: any) => {
                acc[item.partidaId] = (acc[item.partidaId] || 0) + 1;
                return acc;
              },
              {} as Record<string, number>,
            );

            const result = [];
            let i = 0;
            while (i < items.length) {
              const item = items[i];
              const isTitulo = 
                item.data.level === 1 || 
                (item.data as any).tipo === "TITULO" || 
                (item.data as any).columnK === "TITULO" ||
                (item.data as any).presupuesto === "TITULO";
              
              const isNivel1 = item.data.level === 1;

              const renderItem = (currItem: any, index: number) => {
                const isDuplicate = idFrequency[currItem.partidaId] > 1;
                const itemIsTitulo = 
                  currItem.data.level === 1 || 
                  (currItem.data as any).tipo === "TITULO" || 
                  (currItem.data as any).columnK === "TITULO" ||
                  (currItem.data as any).presupuesto === "TITULO";
                const itemIsNivel1 = currItem.data.level === 1;

                const getPDFBgColor = (level: number) => {
                  if (level === 1) return '#000000';
                  if (level === 2) return '#9A9A9A';
                  if (level === 3) return '#FFFFFF';
                  return 'transparent';
                };

                const getPDFRowStyle = (level: number) => {
                  const bgColor = getPDFBgColor(level);
                  const paddingVertical = (level === 1 || level === 2) ? 3 : (level === 3 ? 2 : 1);
                  const borderBottom = level === 3 ? { borderBottomWidth: 0.5, borderBottomColor: '#E5E5E5' } : {};
                  
                  return {
                    ...styles.itemRow,
                    backgroundColor: bgColor,
                    paddingVertical,
                    ...borderBottom,
                    marginBottom: (level <= 3) ? 4 : 0,
                  };
                };

                const isBold = currItem.data.level <= 3;

                if (itemIsTitulo) {
                  const textColor = currItem.data.level === 1 ? '#FFFFFF' : '#000000';
                  
                  return (
                    <View 
                      key={currItem.instanceId} 
                      style={getPDFRowStyle(currItem.data.level)}
                      break={index !== 0 && itemIsNivel1}
                      wrap={false} 
                    >
                      <Text style={[isBold ? styles.itemCodeBold : styles.itemCode, { color: isDuplicate && currItem.data.level !== 1 ? '#198e00' : textColor }]} hyphenationCallback={word => [word]}>{currItem.data.code}</Text>
                      <View style={styles.gap} />
                      <Text style={[isBold ? styles.itemNameBold : styles.itemName, { color: isDuplicate && currItem.data.level !== 1 ? '#198e00' : textColor, flex: 1 }]} hyphenationCallback={word => [word]}>{currItem.data.name}</Text>
                    </View>
                  );
                }
 
                return (
                  <View key={currItem.instanceId} style={styles.itemContainer}>
                    <View style={[getPDFRowStyle(currItem.data.level), { marginBottom: 0 }]} wrap={false}>
                      <Text style={[isBold ? styles.itemCodeBold : styles.itemCode, { color: isDuplicate ? '#198e00' : '#000000' }]} hyphenationCallback={word => [word]}>{currItem.data.code}</Text>
                      <View style={styles.gap} />
                      <View style={styles.itemTextContainer}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 }}>
                          <Text style={[isBold ? styles.itemNameBold : styles.itemName, { color: isDuplicate ? '#198e00' : '#000000' }]} hyphenationCallback={word => [word]}>{currItem.data.name}</Text>
                          {!isSummarized && (
                            <View style={styles.unitAndIndus}>
                              {currItem.componentIds && currItem.componentIds.length > 0 && currItem.componentIds.map(cid => {
                                const ci = project?.componentesIndustrializados?.find((c: any) => c.id === cid);
                                if (!ci) return null;
                                return (
                                  <View key={cid} style={styles.ciTag}>
                                    <View style={styles.cubeIcon} />
                                    <Text>{ci.code}</Text>
                                  </View>
                                );
                              })}
                              <Text style={styles.unit} hyphenationCallback={word => [word]}>{currItem.unit === 'x' ? currItem.customUM : formatUnit(currItem.unit)}</Text>
                              <Text style={currItem.isIndustrializado ? styles.industrializado : styles.tradicional}>
                                {currItem.isIndustrializado ? "OFF-SITE" : "ON-SITE"}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>

                    <View style={{ marginLeft: 93 }}>
                      {currItem.customText && currItem.customText.trim() !== "" ? (
                        <Text style={[styles.customText, { color: '#323232' }]} hyphenationCallback={word => [word]}>
                          {currItem.customText}
                        </Text>
                      ) : null}

                      {!isSummarized && currItem.specification && currItem.specification.trim() !== "" ? (
                        <View style={{ marginTop: 4, marginBottom: 18.75 }}>
                          {currItem.specification.split('\n').map((para, pIdx) => (
                            para.trim() === "" ? (
                              <View key={pIdx} style={{ height: 8 }} />
                            ) : (
                              <Text key={pIdx} style={[styles.specification, { color: '#323232', marginBottom: 4 }]} hyphenationCallback={word => [word]}>
                                {para}
                              </Text>
                            )
                          ))}
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              };

              // Logic to group title with its first child if applicable
              if (isTitulo && i + 1 < items.length) {
                const nextItem = items[i + 1];
                const nextIsTitulo = 
                  nextItem.data.level === 1 || 
                  (nextItem.data as any).tipo === "TITULO";
                
                // If it's a title and the next is NOT a title, group them
                if (!nextIsTitulo) {
                  result.push(
                    <View key={`group-${item.instanceId}`}>
                      {renderItem(item, i)}
                      {renderItem(nextItem, i + 1)}
                    </View>
                  );
                  i += 2;
                  continue;
                }
              }

              result.push(renderItem(item, i));
              i++;
            }
            return result;
          })()}
        </View>

        {/* Footer */}
        <View style={styles.footer} fixed>
          <Text render={({ pageNumber, totalPages }) => (
            `${pageNumber} de ${totalPages}`
          )} />
        </View>
      </Page>
    </Document>
  );
};
