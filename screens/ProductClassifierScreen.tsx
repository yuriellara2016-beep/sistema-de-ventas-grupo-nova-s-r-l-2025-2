import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList, Alert, Modal, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { THEME, SPACING } from '../lib/theme';
import { upsertManyClassifiedProducts, getClassifiedProducts, pullClassifiedFromConvex, pushClassifiedToConvex } from '../lib/classifiedProducts';
import DayStatusBanner from '../components/DayStatusBanner';
import { isoToDisplay } from '../lib/date';

// CLASIFICADOR DE PRODUCTOS - MÓDULO INDEPENDIENTE
// =====================================================
// Este módulo gestiona el catálogo de productos base del sistema
// Cada producto contiene: código único, descripción y unidad de medida
// 
// FLUJO DE INTEGRACIÓN:
// 1. Admin crea productos en este clasificador (ej: COCA001 - Bebida Gaseosa 2L - Unidad)
// 2. Estos productos pueden usarse en Entradas de Inventario (ProductsScreen)
// 3. Se almacenan en AsyncStorage bajo la clave 'classified_products'
// 4. Los vendedores pueden usarlos para registrar compras, transferencias y ajustes
//
// NOTA: Este módulo está completamente separado de la lógica de inventario
// No modifica el stock ni crea movimientos de inventario directamente
// Solo define el CATÁLOGO de productos disponibles

// Unidades de medida predefinidas
const MEASUREMENT_UNITS = [
  'Unidad',
  'Kilogramo (kg)',
  'Gramo (g)',
  'Litro (L)',
  'Mililitro (mL)',
  'Metro (m)',
  'Centímetro (cm)',
  'Caja',
  'Paquete',
  'Docena',
];

export type ClassifiedProduct = {
  id: string;
  code: string; // Código único del producto (ej: COCA001)
  description: string; // Descripción completa (ej: Bebida Gaseosa 2L)
  unit: string; // Unidad de medida (ej: Unidad, kg, L, etc)
  createdAt: string; // ISO timestamp
};

export default function ProductClassifierScreen() {
  const [products, setProducts] = useState<ClassifiedProduct[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form fields
  const [formCode, setFormCode] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formUnit, setFormUnit] = useState('Unidad');
  const [unitModalVisible, setUnitModalVisible] = useState(false);

  // CSV import
  const [importVisible, setImportVisible] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);

  // Load products from AsyncStorage on mount
  useEffect(() => {
    loadProducts();
  }, []);

  async function loadProducts() {
    try {
      const AsyncStorage = await import('@react-native-async-storage/async-storage').then(m => m.default);
      const stored = await AsyncStorage.getItem('classified_products');
      if (stored) {
        const parsed = JSON.parse(stored);
        setProducts(parsed.sort((a: ClassifiedProduct, b: ClassifiedProduct) => 
          b.createdAt.localeCompare(a.createdAt)
        ));
      } else {
        setProducts([]);
      }
    } catch (err) {
      console.warn('Error loading products:', err);
    }
  }

  async function saveProducts(newProducts: ClassifiedProduct[]) {
    try {
      const AsyncStorage = await import('@react-native-async-storage/async-storage').then(m => m.default);
      await AsyncStorage.setItem('classified_products', JSON.stringify(newProducts));
      setProducts(newProducts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (err) {
      Alert.alert('Error', 'No se pudo guardar el producto');
    }
  }

  function openForm(product?: ClassifiedProduct) {
    if (product) {
      setEditingId(product.id);
      setFormCode(product.code);
      setFormDescription(product.description);
      setFormUnit(product.unit);
    } else {
      setEditingId(null);
      setFormCode('');
      setFormDescription('');
      setFormUnit('Unidad');
    }
    setModalVisible(true);
  }

  function closeForm() {
    setModalVisible(false);
    setEditingId(null);
    setFormCode('');
    setFormDescription('');
    setFormUnit('Unidad');
  }

  async function saveProduct() {
    // Validations
    if (!formCode.trim()) {
      Alert.alert('Error', 'El código del producto es requerido');
      return;
    }

    if (!formDescription.trim()) {
      Alert.alert('Error', 'La descripción del producto es requerida');
      return;
    }

    // Check for duplicate codes (excluding current product if editing)
    const duplicateExists = products.some(p => 
      p.code.toUpperCase() === formCode.toUpperCase() && p.id !== editingId
    );

    if (duplicateExists) {
      Alert.alert('Error', 'Ya existe un producto con este código');
      return;
    }

    let updatedProducts: ClassifiedProduct[];

    if (editingId) {
      // Update existing product
      updatedProducts = products.map(p =>
        p.id === editingId
          ? { ...p, code: formCode.trim().toUpperCase(), description: formDescription.trim(), unit: formUnit }
          : p
      );
    } else {
      // Create new product
      const newProduct: ClassifiedProduct = {
        id: `prod_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        code: formCode.trim().toUpperCase(),
        description: formDescription.trim(),
        unit: formUnit,
        createdAt: new Date().toISOString(),
      };
      updatedProducts = [newProduct, ...products];
    }

    await saveProducts(updatedProducts);
    closeForm();

    Alert.alert(
      '✅ Éxito',
      editingId ? 'Producto actualizado correctamente' : 'Producto creado correctamente'
    );
  }

  async function deleteProduct(id: string) {
    const product = products.find(p => p.id === id);
    
    if (Platform.OS === 'web') {
      const updatedProducts = products.filter(p => p.id !== id);
      await saveProducts(updatedProducts);
      Alert.alert('✅ Eliminado', `Producto "${product?.description}" eliminado correctamente`);
      return;
    }

    Alert.alert(
      '⚠️ Confirmar Eliminación',
      `¿Desea eliminar el producto "${product?.description}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const updatedProducts = products.filter(p => p.id !== id);
            await saveProducts(updatedProducts);
            Alert.alert('✅ Eliminado', `Producto "${product?.description}" eliminado correctamente`);
          },
        },
      ]
    );
  }

  // CSV import: expect lines: code,description,unit
  async function importFromCsv(csv: string) {
    try {
      const lines = csv.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length === 0) {
        Alert.alert('Error', 'El contenido CSV está vacío');
        return;
      }
      const first = lines[0].toLowerCase();
      const hasHeader = first.includes('codigo') || first.includes('code');
      const data = hasHeader ? lines.slice(1) : lines;
      const items: Array<{ code: string; description: string; unit: string }> = [];
      const errors: string[] = [];
      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        // Detectar delimitador (soporta ';' o ',')
        const delimiter = row.includes(';') && !row.includes(',') ? ';' : ',';
        const parts = row.split(delimiter).map(p => p.trim());
        if (parts.length < 3) {
          errors.push(`Línea ${i + 1}: formato incorrecto, se esperan 3 columnas (codigo, descripcion, unidad)`);
          continue;
        }
        const [code, description, unit] = parts;
        if (!code || !description || !unit) {
          errors.push(`Línea ${i + 1}: campos vacíos`);
          continue;
        }
        items.push({ code, description, unit });
      }
      if (items.length === 0) {
        Alert.alert('Error', errors[0] || 'No hay filas válidas');
        return;
      }

      // En web, algunos entornos no soportan botones de Alert; importar directo
      if (Platform.OS === 'web') {
        await upsertManyClassifiedProducts(items);
        setImportVisible(false);
        setCsvText('');
        await loadProducts();
        Alert.alert('✅ Importación Exitosa', `Se importaron ${items.length} productos correctamente`);
        return;
      }

      Alert.alert(
        '📥 Confirmar Importación',
        `Se importarán ${items.length} productos. ${errors.length > 0 ? `\nErrores: ${errors.length}` : ''}`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Importar',
            onPress: async () => {
              await upsertManyClassifiedProducts(items);
              setImportVisible(false);
              setCsvText('');
              await loadProducts();
              Alert.alert('✅ Importación Exitosa', `Se importaron ${items.length} productos correctamente`);
            },
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'No se pudo importar CSV');
    }
  }

  // Permitir seleccionar archivo CSV y precargarlo en el textarea
  async function pickCsvFile() {
    try {
      // Use the shared helper (SDK 54 safe). It opens the system picker and reads text.
      const { importCSVFile } = await import('../lib/file');
      const content = await importCSVFile();
      if (!content) return;
      setCsvText(content);
      setImportVisible(true);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'No se pudo leer el archivo CSV');
    }
  }

  async function pullFromBackend() {
    try {
      setSyncBusy(true);
      const res = await pullClassifiedFromConvex();
      await loadProducts();
      Alert.alert('🔄 Sincronizado', res ? `Se descargaron ${res.pulled} productos` : 'No se pudo sincronizar');
    } finally {
      setSyncBusy(false);
    }
  }

  async function pushToBackend() {
    try {
      setSyncBusy(true);
      const res = await pushClassifiedToConvex();
      Alert.alert('☁️ Publicado', res ? `Se enviaron ${res.pushed} productos` : 'No se pudo sincronizar');
    } finally {
      setSyncBusy(false);
    }
  }

  // Filter products based on search
  const filteredProducts = products.filter(p =>
    p.code.includes(searchQuery.toUpperCase()) ||
    p.description.toUpperCase().includes(searchQuery.toUpperCase())
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Day Status Banner */}
      <DayStatusBanner />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>📦 Clasificador de Productos</Text>
        <Text style={styles.subtitle}>Gestiona el catálogo de productos base</Text>
      </View>

      {/* Search and Actions */}
      <View style={styles.searchContainer}>
        <MaterialCommunityIcons name="magnify" size={20} color={THEME.colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por código o descripción..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholderTextColor={THEME.colors.textSecondary}
        />
        {searchQuery !== '' && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <MaterialCommunityIcons name="close-circle" size={20} color={THEME.colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: SPACING.small, marginHorizontal: SPACING.medium, marginBottom: SPACING.medium }}>
        <TouchableOpacity 
          style={[styles.addButton, { flex: 1 }]} 
          onPress={() => openForm()}
        >
          <MaterialCommunityIcons name="plus" size={20} color="#FFF" />
          <Text style={styles.addButtonText}>Nuevo Producto</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.addButton, { backgroundColor: '#0EA5E9', flex: 1 }]} 
          onPress={() => setImportVisible(true)}
        >
          <MaterialCommunityIcons name="file-import" size={20} color="#FFF" />
          <Text style={styles.addButtonText}>Importar CSV</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: 'row', gap: SPACING.small, marginHorizontal: SPACING.medium, marginBottom: SPACING.small }}>
        <TouchableOpacity 
          style={[styles.addButton, { backgroundColor: '#64748B', flex: 1 }]} 
          onPress={pullFromBackend}
          disabled={syncBusy}
        >
          <MaterialCommunityIcons name="cloud-download" size={20} color="#FFF" />
          <Text style={styles.addButtonText}>Descargar de Convex</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.addButton, { backgroundColor: '#22C55E', flex: 1 }]} 
          onPress={pushToBackend}
          disabled={syncBusy}
        >
          <MaterialCommunityIcons name="cloud-upload" size={20} color="#FFF" />
          <Text style={styles.addButtonText}>Subir a Convex</Text>
        </TouchableOpacity>
      </View>

      {/* Products List */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="package-variant-closed" size={48} color={THEME.colors.textSecondary} />
            <Text style={styles.emptyText}>
              {products.length === 0 ? 'No hay productos clasificados' : 'No se encontraron resultados'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.productCard}>
            <View style={styles.productInfo}>
              <View style={styles.codeContainer}>
                <Text style={styles.code}>{item.code}</Text>
                <View style={styles.unitBadge}>
                  <Text style={styles.unitBadgeText}>{item.unit}</Text>
                </View>
              </View>
              <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
              <Text style={styles.createdAt}>
                {isoToDisplay(item.createdAt)}
              </Text>
            </View>

            {/* Actions */}
            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.editButton}
                onPress={() => openForm(item)}
              >
                <MaterialCommunityIcons name="pencil" size={18} color="#2563EB" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => deleteProduct(item.id)}
              >
                <MaterialCommunityIcons name="trash-can" size={18} color="#DC2626" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      {/* Form Modal */}
      <Modal visible={modalVisible} animationType="slide" onRequestClose={closeForm}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={closeForm} style={styles.closeButton}>
              <MaterialCommunityIcons name="close" size={24} color={THEME.colors.text} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {editingId ? '✏️ Editar Producto' : '➕ Nuevo Producto'}
            </Text>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.formContent}>
            {/* Code Input */}
            <View style={styles.formSection}>
              <Text style={styles.formLabel}>Código del Producto *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Ej: PROD001"
                value={formCode}
                onChangeText={setFormCode}
                autoCapitalize="characters"
                editable={!editingId} // No permitir cambiar código si se está editando
                placeholderTextColor={THEME.colors.textSecondary}
              />
              {editingId && (
                <Text style={styles.helperText}>El código no se puede cambiar después de crear el producto</Text>
              )}
            </View>

            {/* Description Input */}
            <View style={styles.formSection}>
              <Text style={styles.formLabel}>Descripción del Producto *</Text>
              <TextInput
                style={[styles.formInput, styles.descriptionInput]}
                placeholder="Ej: Bebida gaseosa 2L"
                value={formDescription}
                onChangeText={setFormDescription}
                multiline
                numberOfLines={3}
                placeholderTextColor={THEME.colors.textSecondary}
              />
            </View>

            {/* Unit Selection */}
            <View style={styles.formSection}>
              <Text style={styles.formLabel}>Unidad de Medida *</Text>
              <TouchableOpacity
                style={styles.unitButton}
                onPress={() => setUnitModalVisible(true)}
              >
                <Text style={styles.unitButtonText}>{formUnit}</Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={THEME.colors.primary} />
              </TouchableOpacity>
            </View>

            {/* Unit Selection Modal */}
            <Modal visible={unitModalVisible} animationType="slide" transparent onRequestClose={() => setUnitModalVisible(false)}>
              <SafeAreaView style={styles.unitModalContainer}>
                <View style={styles.unitModalContent}>
                  <View style={styles.unitModalHeader}>
                    <Text style={styles.unitModalTitle}>Seleccionar Unidad</Text>
                    <TouchableOpacity onPress={() => setUnitModalVisible(false)}>
                      <MaterialCommunityIcons name="close" size={24} color={THEME.colors.text} />
                    </TouchableOpacity>
                  </View>

                  <FlatList
                    data={MEASUREMENT_UNITS}
                    keyExtractor={(item) => item}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={[
                          styles.unitOption,
                          formUnit === item && styles.unitOptionActive
                        ]}
                        onPress={() => {
                          setFormUnit(item);
                          setUnitModalVisible(false);
                        }}
                      >
                        <Text style={[
                          styles.unitOptionText,
                          formUnit === item && styles.unitOptionTextActive
                        ]}>
                          {item}
                        </Text>
                        {formUnit === item && (
                          <MaterialCommunityIcons name="check" size={20} color={THEME.colors.onPrimary} />
                        )}
                      </TouchableOpacity>
                    )}
                  />
                </View>
              </SafeAreaView>
            </Modal>

            {/* Info Box */}
            <View style={styles.infoBox}>
              <MaterialCommunityIcons name="information-outline" size={18} color="#0EA5E9" />
              <Text style={styles.infoText}>
                Los productos clasificados se podrán usar en los tipos de entrada (compras, transferencias, ajustes)
              </Text>
            </View>
          </View>

          {/* Footer Buttons */}
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={closeForm}>
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveButton} onPress={saveProduct}>
              <Text style={styles.saveButtonText}>
                {editingId ? 'Actualizar' : 'Crear'} Producto
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* CSV Import Modal */}
      <Modal visible={importVisible} animationType="slide" onRequestClose={() => setImportVisible(false)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setImportVisible(false)} style={styles.closeButton}>
              <MaterialCommunityIcons name="close" size={24} color={THEME.colors.text} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>📥 Importar Clasificador (CSV)</Text>
            <View style={{ width: 40 }} />
          </View>
          <ScrollView style={{ flex: 1, paddingHorizontal: SPACING.medium, paddingVertical: SPACING.large }}>
            <Text style={styles.formLabel}>Pega el CSV con columnas: código, descripción, unidad</Text>
            {/* Botón para elegir archivo CSV */}
            <TouchableOpacity
              onPress={pickCsvFile}
              style={{
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACING.small,
                backgroundColor: THEME.colors.surfaceVariant,
                borderWidth: 1,
                borderColor: THEME.colors.outline,
                paddingHorizontal: SPACING.small,
                paddingVertical: SPACING.small,
                borderRadius: THEME.radii.md,
                marginBottom: SPACING.small,
              }}
            >
              <MaterialCommunityIcons name="file-upload" size={18} color={THEME.colors.primary} />
              <Text style={{ color: THEME.colors.primary, fontWeight: '700' }}>Seleccionar archivo CSV</Text>
            </TouchableOpacity>
            <TextInput
              style={[styles.formInput, { minHeight: 140, textAlignVertical: 'top' }]}
              placeholder={"COD001,COCA COLA 2L,Unidad\nAZU001,Azúcar 1kg,Kilogramo (kg)"}
              value={csvText}
              onChangeText={setCsvText}
              multiline
              autoCapitalize="characters"
            />
            <View style={styles.infoBox}>
              <MaterialCommunityIcons name="information-outline" size={18} color="#0EA5E9" />
              <Text style={styles.infoText}>
                Los códigos duplicados se actualizan, los nuevos se crean. Esta importación no modifica el inventario.
              </Text>
            </View>
          </ScrollView>
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setImportVisible(false)}>
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveButton} onPress={() => importFromCsv(csvText)} disabled={!csvText.trim()}>
              <Text style={styles.saveButtonText}>Importar</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  header: {
    paddingHorizontal: SPACING.medium,
    paddingVertical: SPACING.medium,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.outline,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: THEME.colors.text,
    marginBottom: SPACING.tiny,
  },
  subtitle: {
    fontSize: 13,
    color: THEME.colors.textSecondary,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    marginHorizontal: SPACING.medium,
    marginVertical: SPACING.small,
    paddingHorizontal: SPACING.small,
    borderRadius: THEME.radii.md,
    borderWidth: 1,
    borderColor: THEME.colors.outline,
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: SPACING.small,
    paddingVertical: SPACING.small,
    fontSize: 14,
    color: THEME.colors.text,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.small,
    marginHorizontal: SPACING.medium,
    marginBottom: SPACING.medium,
    paddingVertical: SPACING.medium,
    backgroundColor: THEME.colors.primary,
    borderRadius: THEME.radii.md,
  },
  addButtonText: {
    color: THEME.colors.onPrimary,
    fontWeight: '700',
    fontSize: 15,
  },
  listContent: {
    paddingHorizontal: SPACING.medium,
    paddingBottom: SPACING.large,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.xlarge,
  },
  emptyText: {
    marginTop: SPACING.medium,
    fontSize: 15,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.md,
    padding: SPACING.medium,
    marginBottom: SPACING.small,
    borderWidth: 1,
    borderColor: THEME.colors.outline,
  },
  productInfo: {
    flex: 1,
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.small,
    marginBottom: SPACING.tiny,
  },
  code: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.colors.primary,
    backgroundColor: THEME.colors.surfaceVariant,
    paddingHorizontal: SPACING.small,
    paddingVertical: 2,
    borderRadius: THEME.radii.sm,
  },
  unitBadge: {
    paddingHorizontal: SPACING.small,
    paddingVertical: 2,
    backgroundColor: '#E0F2FE',
    borderRadius: THEME.radii.sm,
  },
  unitBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0369A1',
  },
  description: {
    fontSize: 14,
    color: THEME.colors.text,
    fontWeight: '500',
    marginBottom: SPACING.tiny,
  },
  createdAt: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.small,
    marginLeft: SPACING.small,
  },
  editButton: {
    padding: SPACING.small,
    backgroundColor: '#EFF6FF',
    borderRadius: THEME.radii.sm,
  },
  deleteButton: {
    padding: SPACING.small,
    backgroundColor: '#FEE2E2',
    borderRadius: THEME.radii.sm,
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.medium,
    paddingVertical: SPACING.medium,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.outline,
  },
  closeButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: THEME.colors.text,
  },
  formContent: {
    flex: 1,
    paddingHorizontal: SPACING.medium,
    paddingVertical: SPACING.large,
  },
  formSection: {
    marginBottom: SPACING.large,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.colors.text,
    marginBottom: SPACING.small,
  },
  formInput: {
    borderWidth: 1,
    borderColor: THEME.colors.outline,
    borderRadius: THEME.radii.md,
    paddingHorizontal: SPACING.small,
    paddingVertical: SPACING.small,
    fontSize: 14,
    color: THEME.colors.text,
    backgroundColor: THEME.colors.surface,
  },
  descriptionInput: {
    textAlignVertical: 'top',
    minHeight: 80,
  },
  helperText: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: SPACING.tiny,
    fontStyle: 'italic',
  },
  unitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: THEME.colors.outline,
    borderRadius: THEME.radii.md,
    paddingHorizontal: SPACING.small,
    paddingVertical: SPACING.small,
    backgroundColor: THEME.colors.surface,
  },
  unitButtonText: {
    fontSize: 14,
    color: THEME.colors.text,
    fontWeight: '500',
  },
  unitModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  unitModalContent: {
    maxHeight: '75%',
    backgroundColor: THEME.colors.surface,
    borderTopLeftRadius: THEME.radii.lg,
    borderTopRightRadius: THEME.radii.lg,
  },
  unitModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.medium,
    paddingVertical: SPACING.medium,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.outline,
  },
  unitModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.colors.text,
  },
  unitOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.medium,
    paddingVertical: SPACING.medium,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.outlineVariant,
  },
  unitOptionActive: {
    backgroundColor: THEME.colors.surfaceVariant,
  },
  unitOptionText: {
    fontSize: 14,
    color: THEME.colors.text,
  },
  unitOptionTextActive: {
    fontWeight: '700',
    color: THEME.colors.primary,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.small,
    padding: SPACING.medium,
    backgroundColor: '#E0F2FE',
    borderRadius: THEME.radii.md,
    marginVertical: SPACING.large,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#0369A1',
    lineHeight: 18,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: SPACING.small,
    paddingHorizontal: SPACING.medium,
    paddingVertical: SPACING.medium,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.outline,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: SPACING.medium,
    backgroundColor: THEME.colors.surfaceVariant,
    borderRadius: THEME.radii.md,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontWeight: '700',
    color: THEME.colors.text,
    fontSize: 15,
  },
  saveButton: {
    flex: 1,
    paddingVertical: SPACING.medium,
    backgroundColor: THEME.colors.primary,
    borderRadius: THEME.radii.md,
    alignItems: 'center',
  },
  saveButtonText: {
    fontWeight: '700',
    color: THEME.colors.onPrimary,
    fontSize: 15,
  },
});