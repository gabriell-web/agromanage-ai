import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

// Exemplo de novembro de 2026 em docs/requisitos.md. Valores em centavos.
const receita = 65000;
const despesas = [
  { nome: 'Sementes', valor: 12000 },
  { nome: 'Transporte de insumos', valor: 8000 },
  { nome: 'Insumos', valor: 5000 },
];
const totalDespesas = despesas.reduce((soma, item) => soma + item.valor, 0);
const moeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const emReais = (centavos: number) => moeda.format(centavos / 100);

export function Summary({ back }: { back: () => void }) {
  const [aberto, setAberto] = useState(false);

  return (
    <ScrollView style={styles.fundo} contentContainerStyle={styles.pagina}>
      <StatusBar style="dark" />
      <View style={styles.conteudo}>
        <Pressable
          accessibilityRole="button"
          onPress={back}
          style={{ paddingVertical: 12 }}
        >
          <Text style={styles.texto}>← Voltar</Text>
        </Pressable>
        <Image
          source={require('./assets/logo-agromanage-ai.png')}
          accessibilityLabel="AgroManage AI"
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.exemplo}>DEMONSTRAÇÃO COM DADOS FICTÍCIOS</Text>
        <Text style={styles.titulo} accessibilityRole="header">
          Plantio de milho
        </Text>
        <Text style={styles.texto}>Novembro de 2026</Text>
        <View style={styles.resumo}>
          <Text style={styles.claro}>Resultado simples</Text>
          <Text style={styles.valor}>{emReais(receita - totalDespesas)}</Text>
          <View style={styles.linha}>
            <Text style={styles.claro}>Receitas</Text>
            <Text style={styles.claro}>{emReais(receita)}</Text>
          </View>
          <View style={styles.linha}>
            <Text style={styles.claro}>Despesas</Text>
            <Text style={styles.claro}>{emReais(totalDespesas)}</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: aberto }}
          onPress={() => setAberto(!aberto)}
          style={({ pressed }) => [styles.botao, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.acao}>
            {aberto ? 'Ocultar despesas' : 'Ver despesas'}
          </Text>
        </Pressable>
        {aberto &&
          despesas.map((item) => (
            <View key={item.nome} style={styles.linha}>
              <Text style={[styles.texto, { flex: 1 }]}>{item.nome}</Text>
              <Text style={styles.texto}>{emReais(item.valor)}</Text>
            </View>
          ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fundo: { backgroundColor: '#F7F5ED' },
  pagina: {
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 40,
    paddingBottom: 48,
  },
  conteudo: { width: '100%', maxWidth: 440 },
  logo: { width: 260, maxWidth: '100%', height: 76, marginBottom: 12 },
  exemplo: {
    color: '#236547',
    fontWeight: '700',
    fontSize: 12,
    letterSpacing: 1,
  },
  titulo: {
    fontSize: 32,
    fontWeight: '700',
    color: '#18332A',
    marginVertical: 6,
  },
  texto: { fontSize: 17, color: '#18332A' },
  resumo: {
    backgroundColor: '#18332A',
    borderRadius: 20,
    padding: 22,
    marginTop: 22,
  },
  claro: { color: '#F7F5ED', fontSize: 17 },
  valor: { color: '#FFF', fontSize: 36, fontWeight: '700', marginVertical: 8 },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  botao: {
    backgroundColor: '#236547',
    borderRadius: 12,
    padding: 16,
    marginVertical: 12,
  },
  acao: { color: '#FFF', fontSize: 17, fontWeight: '700', textAlign: 'center' },
});
