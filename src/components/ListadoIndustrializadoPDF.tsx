import React from 'react';
import { Page, Text, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer';
import { ELEMENTAL_LOGO_BASE64 } from '../lib/assets';

// Disable hyphenation
Font.registerHyphenationCallback(word => [word]);

// Styles (Reusing exact same styles for consistency)
const styles = StyleSheet.create({
  page: {
    paddingTop: 54,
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
    alignItems: 'flex-start',
    borderBottomWidth: 0,
    paddingBottom: 6,
    marginBottom: 15,
    opacity: 0.5,
  },
  logo: {
    height: 10,
    width: 102.6,
    objectFit: 'contain',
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
    fontSize: 7.5,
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
    justifyContent: 'flex-end',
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
  industrializedSection: {
    marginBottom: 10,
  },
  ciHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  ciCode: {
    fontSize: 11,
    fontWeight: 700,
    backgroundColor: '#000',
    color: '#FFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 1,
  },
  ciTitle: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
  },
  ciType: {
    fontSize: 8,
    color: '#666',
    textTransform: 'uppercase',
    marginTop: 1,
  },
  ciItemRow: {
    flexDirection: 'row',
    marginBottom: 12,
    gap: 12,
  },
  itemIndex: {
    fontSize: 11,
    fontWeight: 700,
    color: '#888',
    width: 15,
  },
  itemContent: {
    flex: 1,
  },
  itemIndication: {
    fontSize: 11,
    fontWeight: 700,
    color: '#000',
    marginBottom: 2,
  },
  itemMeta: {
    fontSize: 9,
    color: '#AAA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemCodeBold: {
    fontWeight: 700,
  },
  ciDescription: {
    fontSize: 10,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
    lineHeight: 1.3,
  },
  flagContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
    alignItems: 'center',
  },
  flagItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  checkbox: {
    width: 6,
    height: 6,
    borderWidth: 0.5,
    borderColor: '#000',
    borderRadius: 1,
  },
  checkboxChecked: {
    backgroundColor: '#000',
  },
  flagLabel: {
    fontSize: 7,
    fontWeight: 700,
    textTransform: 'uppercase',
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

export const ListadoIndustrializadoPDF = ({ project, sheetItems, partidasMap, paperSize }: any) => {
  const size = paperSize || 'A4';
  const componentes = project?.componentesIndustrializados || [];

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
            <Text style={styles.docType}>Estándar NCh 1156</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          <View style={styles.titleSection}>
            <Text style={styles.mainTitle}>Componentes Industrializados</Text>
          </View>

          {componentes.length === 0 ? (
            <Text style={{ fontSize: 10, color: '#888', textAlign: 'center', marginTop: 40 }}>
              No hay componentes industrializados creados para este proyecto.
            </Text>
          ) : (
            componentes.map((ci: any, index: number) => {
              const ciItems = (sheetItems || []).filter((item: any) => 
                (item.componentIds || []).includes(ci.id)
              );

              return (
                <View key={ci.id || index} style={{ marginBottom: 20 }} wrap={false}>
                  <View style={styles.ciHeader}>
                    <Text style={styles.ciCode}>{ci.code}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ciTitle}>{ci.title}</Text>
                      <Text style={styles.ciType}>{ci.type}</Text>
                      {ci.description && (
                        <Text style={styles.ciDescription}>{ci.description}</Text>
                      )}
                    </View>
                  </View>

                  <View style={{ marginLeft: 6 }}>
                    {ciItems.map((item: any, idx: number) => {
                      const pData = (partidasMap || new Map()).get(item.partidaId);
                      if (!pData) return null;
                      return (
                        <View key={item.instanceId} style={styles.ciItemRow}>
                          <Text style={styles.itemIndex}>{idx + 1}.</Text>
                          <View style={styles.itemContent}>
                            <Text style={styles.itemIndication}>
                              {item.customText || pData.name}
                            </Text>
                            <View style={styles.itemMeta}>
                              <Text style={styles.itemCodeBold}>[{pData.code}]</Text>
                              <Text style={{ textTransform: 'uppercase' }}>{pData.name}</Text>
                            </View>

                            {/* Suministro / Instalación Flags */}
                            <View style={styles.flagContainer}>
                              <View style={styles.flagItem}>
                                <View style={[styles.checkbox, item.supply && styles.checkboxChecked]} />
                                <Text style={[styles.flagLabel, !item.supply && { color: '#AAA' }]}>Suministro</Text>
                              </View>
                              <View style={styles.flagItem}>
                                <View style={[styles.checkbox, item.install && styles.checkboxChecked]} />
                                <Text style={[styles.flagLabel, !item.install && { color: '#AAA' }]}>Instalación</Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })
          )}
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
