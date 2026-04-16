/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback } from 'react';
import { 
  Search, 
  FileText, 
  Download, 
  Trash2, 
  AlertCircle, 
  CheckCircle2, 
  Loader2,
  Building2,
  Phone,
  MapPin,
  Calendar,
  Activity
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CnpjData {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string;
  situacao_cadastral: string;
  data_situacao_cadastral: string;
  data_inicio_atividade: string;
  cnae_fiscal_descricao: string;
  cnaes_secundarios: Array<{ codigo: number; descricao: string }>;
  telefone_1: string;
  municipio: string;
  uf: string;
  logradouro: string;
  numero: string;
  bairro: string;
  cep: string;
}

interface ConsultationResult {
  cnpj: string;
  originalValue: string;
  status: 'loading' | 'success' | 'error';
  data?: CnpjData;
  error?: string;
}

export default function App() {
  const [cnpjInput, setCnpjInput] = useState('');
  const [results, setResults] = useState<ConsultationResult[]>([]);
  const [isConsulting, setIsConsulting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });

  const cleanCnpj = (value: string) => value.replace(/\D/g, '');

  const fetchCnpjData = async (cnpj: string): Promise<CnpjData> => {
    const sources = [
      {
        name: 'BrasilAPI',
        url: `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`,
        parser: (data: any) => data
      },
      {
        name: 'Minha Receita',
        url: `https://minhareceita.org/${cnpj}`,
        parser: (data: any) => ({
          cnpj: data.cnpj,
          razao_social: data.razao_social,
          nome_fantasia: data.nome_fantasia,
          situacao_cadastral: data.descricao_situacao_cadastral,
          data_situacao_cadastral: data.data_situacao_cadastral,
          data_inicio_atividade: data.data_inicio_atividade,
          cnae_fiscal_descricao: data.cnae_fiscal_descricao,
          cnaes_secundarios: data.cnaes_secundarios || [],
          telefone_1: data.ddd_telefone_1,
          municipio: data.municipio,
          uf: data.uf,
          logradouro: data.logradouro,
          numero: data.numero,
          bairro: data.bairro,
          cep: data.cep
        })
      },
      {
        name: 'ReceitaWS',
        url: `https://receitaws.com.br/v1/cnpj/${cnpj}`,
        parser: (data: any) => ({
          cnpj: data.cnpj.replace(/\D/g, ''),
          razao_social: data.nome,
          nome_fantasia: data.fantasia,
          situacao_cadastral: data.situacao,
          data_situacao_cadastral: data.data_situacao,
          data_inicio_atividade: data.abertura,
          cnae_fiscal_descricao: data.atividade_principal?.[0]?.text || '',
          cnaes_secundarios: data.atividades_secundarias?.map((s: any) => ({ descricao: s.text })) || [],
          telefone_1: data.telefone,
          municipio: data.municipio,
          uf: data.uf,
          logradouro: data.logradouro,
          numero: data.numero,
          bairro: data.bairro,
          cep: data.cep.replace(/\D/g, '')
        })
      }
    ];

    let lastError = '';

    for (const source of sources) {
      try {
        const response = await fetch(source.url);
        if (response.ok) {
          const data = await response.json();
          if (data.status === 'ERROR') throw new Error(data.message || 'Erro na ReceitaWS');
          return source.parser(data);
        }
        
        if (response.status === 429) {
          lastError = `Limite de requisições atingido no ${source.name}. Aguarde um momento.`;
          continue; // Tenta a próxima fonte
        }
        
        if (response.status === 404) throw new Error('CNPJ não encontrado');
        
        lastError = `Erro no serviço ${source.name}`;
      } catch (error: any) {
        if (error.message === 'CNPJ não encontrado') throw error;
        lastError = error.message || `Falha ao conectar com ${source.name}`;
      }
    }

    throw new Error(lastError || 'Todas as fontes de consulta falharam. Tente novamente em instantes.');
  };

  const handleRetry = async (cnpj: string) => {
    setResults(prev => prev.map(r => r.cnpj === cnpj ? { ...r, status: 'loading', error: undefined } : r));
    try {
      const data = await fetchCnpjData(cnpj);
      setResults(prev => prev.map(r => r.cnpj === cnpj ? { ...r, status: 'success', data } : r));
    } catch (err: any) {
      setResults(prev => prev.map(r => r.cnpj === cnpj ? { ...r, status: 'error', error: err.message } : r));
    }
  };

  const handleConsult = async () => {
    const rawInputs = cnpjInput
      .split(/[\n,;]/)
      .map(c => cleanCnpj(c))
      .filter(c => c.length > 0);

    // Processa os inputs: completa com 0 se tiver 13 dígitos
    const processedItems = rawInputs.map(item => {
      return {
        original: item,
        processed: item.length === 13 ? '0' + item : item
      };
    });

    // Filtra apenas o que parece ser CNPJ (14) ou CPF (11)
    const itemsToProcess = processedItems.filter(item => item.processed.length === 14 || item.processed.length === 11);

    if (itemsToProcess.length === 0) {
      alert('Por favor, insira ao menos um CNPJ válido (14 dígitos) ou CPF (11 dígitos).');
      return;
    }

    setIsConsulting(true);
    setProgress({ current: 0, total: itemsToProcess.length });
    
    const initialResults: ConsultationResult[] = itemsToProcess.map(item => ({
      cnpj: item.processed,
      originalValue: item.original,
      status: item.processed.length === 11 ? 'error' : 'loading',
      error: item.processed.length === 11 ? 'Este número é um CPF. O sistema consulta apenas CNPJ.' : undefined
    }));
    setResults(initialResults);

    for (let i = 0; i < itemsToProcess.length; i++) {
      const item = itemsToProcess[i];
      setProgress(prev => ({ ...prev, current: i + 1 }));
      
      // Se for CPF, pula a consulta mas mantém o erro no estado
      if (item.processed.length === 11) continue;

      try {
        // Delay progressivo para evitar bloqueios
        const delay = i === 0 ? 0 : 1500;
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
        
        const data = await fetchCnpjData(item.processed);
        setResults(prev => prev.map(r => 
          r.cnpj === item.processed ? { ...r, status: 'success', data } : r
        ));
      } catch (err: any) {
        setResults(prev => prev.map(r => 
          r.cnpj === item.processed ? { ...r, status: 'error', error: err.message || 'Erro ao consultar' } : r
        ));
      }
    }
    setIsConsulting(false);
  };

  const exportToCsv = () => {
    const headers = [
      'Valor Enviado',
      'Valor Corrigido',
      'Razão Social', 
      'Situação', 
      'Data Situação', 
      'Data Abertura', 
      'Cidade', 
      'UF', 
      'Telefone', 
      'Atividade Principal', 
      'Atividades Secundárias'
    ];

    const rows = results
      .filter(r => r.status === 'success' && r.data)
      .map(r => {
        const d = r.data!;
        // Atividades secundárias separadas por vírgula na mesma célula
        const secundarias = d.cnaes_secundarios?.map(s => s.descricao).join(', ') || '';
        return [
          r.originalValue,
          d.cnpj,
          d.razao_social,
          formatSituacao(d.situacao_cadastral),
          d.data_situacao_cadastral,
          d.data_inicio_atividade,
          d.municipio,
          d.uf,
          d.telefone_1,
          d.cnae_fiscal_descricao,
          secundarias
        ].map(val => {
          // Escapa aspas e envolve em aspas para garantir que o Excel trate como texto único
          const escaped = String(val || '').replace(/"/g, '""');
          return `"${escaped}"`;
        }).join(';'); // Ponto e vírgula é o padrão para Excel no Brasil
      });

    // Adiciona o BOM (Byte Order Mark) para o Excel reconhecer UTF-8 (acentos)
    const BOM = '\uFEFF';
    const csvContent = BOM + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `consulta_cnpj_${new Date().getTime()}.csv`;
    link.click();
  };

  const clearResults = () => {
    setResults([]);
    setCnpjInput('');
  };

  const formatDocument = (doc: string) => {
    if (doc.length === 11) {
      return doc.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
    }
    if (doc.length === 14) {
      return doc.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
    }
    return doc;
  };

  const formatSituacao = (situacao: string | number) => {
    const s = String(situacao).toUpperCase();
    const map: Record<string, string> = {
      '1': 'NULA',
      '2': 'ATIVA',
      '3': 'SUSPENSA',
      '4': 'INAPTA',
      '8': 'BAIXADA',
      '01': 'NULA',
      '02': 'ATIVA',
      '03': 'SUSPENSA',
      '04': 'INAPTA',
      '08': 'BAIXADA'
    };
    return map[s] || s;
  };

  const isSituacaoAtiva = (situacao: string | number) => {
    const s = formatSituacao(situacao);
    return s === 'ATIVA';
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <Building2 className="w-8 h-8 text-emerald-600" />
              Consulta CNPJ em Lote
            </h1>
            <p className="text-stone-500 mt-1 italic">Extração de dados simplificada da Receita Federal</p>
          </div>
          
          <div className="flex gap-2">
            {results.length > 0 && (
              <>
                <button
                  onClick={exportToCsv}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors shadow-sm font-medium"
                >
                  <Download className="w-4 h-4" />
                  Exportar CSV
                </button>
                <button
                  onClick={clearResults}
                  className="flex items-center gap-2 px-4 py-2 border border-stone-200 bg-white text-stone-600 rounded-lg hover:bg-stone-50 transition-colors shadow-sm font-medium"
                >
                  <Trash2 className="w-4 h-4" />
                  Limpar
                </button>
              </>
            )}
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Input Section */}
          <section className="lg:col-span-1">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
              <label className="block text-sm font-semibold text-stone-700 mb-2 uppercase tracking-wider">
                Lista de CNPJs
              </label>
              <textarea
                value={cnpjInput}
                onChange={(e) => setCnpjInput(e.target.value)}
                placeholder="Cole aqui os CNPJs (um por linha, ou separados por vírgula)"
                className="w-full h-64 p-4 bg-stone-50 border border-stone-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all resize-none font-mono text-sm"
              />
              <button
                onClick={handleConsult}
                disabled={isConsulting || !cnpjInput.trim()}
                className="w-full mt-4 py-3 bg-stone-900 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-stone-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg active:scale-95"
              >
                {isConsulting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Consultando...
                  </>
                ) : (
                  <>
                    <Search className="w-5 h-5" />
                    Iniciar Consulta
                  </>
                )}
              </button>

              {isConsulting && (
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-stone-500 mb-1">
                    <span>Progresso</span>
                    <span>{progress.current} de {progress.total}</span>
                  </div>
                  <div className="w-full bg-stone-100 h-1.5 rounded-full overflow-hidden">
                    <motion.div 
                      className="bg-emerald-500 h-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${(progress.current / progress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              <p className="mt-4 text-xs text-stone-400 leading-relaxed">
                * O sistema completa automaticamente CNPJs com 13 dígitos (adicionando 0 à esquerda) e identifica CPFs.
                Consultas em lote podem levar alguns segundos devido ao limite de requisições.
              </p>
            </div>
          </section>

          {/* Results Section */}
          <section className="lg:col-span-2">
            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden min-h-[500px]">
              {results.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-12 text-center text-stone-400">
                  <FileText className="w-16 h-16 mb-4 opacity-20" />
                  <p className="text-lg font-medium">Nenhum resultado para exibir</p>
                  <p className="text-sm">Insira os CNPJs ao lado para começar a consulta.</p>
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  <AnimatePresence mode="popLayout">
                    {results.map((result, idx) => (
                      <motion.div
                        key={result.cnpj + idx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="p-6 hover:bg-stone-50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-sm">
                                {formatDocument(result.cnpj)}
                              </span>
                              {result.status === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-stone-400" />}
                              {result.status === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                              {result.status === 'error' && (
                                <div className="flex items-center gap-2">
                                  <AlertCircle className="w-4 h-4 text-red-500" />
                                  {result.cnpj.length === 14 && (
                                    <button 
                                      onClick={() => handleRetry(result.cnpj)}
                                      className="text-[10px] uppercase font-bold text-stone-400 hover:text-stone-600 underline"
                                    >
                                      Repetir
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {result.status === 'success' && result.data && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8 mt-4">
                                <div className="space-y-1">
                                  <h3 className="text-lg font-bold text-stone-900 leading-tight">
                                    {result.data.razao_social}
                                  </h3>
                                  <p className="text-sm text-stone-500 flex items-center gap-1.5">
                                    <Activity className="w-3.5 h-3.5" />
                                    {result.data.cnae_fiscal_descricao}
                                  </p>
                                </div>

                                <div className="grid grid-cols-2 gap-4 text-sm">
                                  <div>
                                    <p className="text-stone-400 uppercase text-[10px] font-bold tracking-widest">Situação</p>
                                    <p className={`font-semibold ${isSituacaoAtiva(result.data.situacao_cadastral) ? 'text-emerald-600' : 'text-red-600'}`}>
                                      {formatSituacao(result.data.situacao_cadastral)}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-stone-400 uppercase text-[10px] font-bold tracking-widest">Abertura</p>
                                    <p className="font-semibold text-stone-700">{result.data.data_inicio_atividade}</p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-4 text-sm text-stone-600">
                                  <div className="flex items-center gap-1.5">
                                    <MapPin className="w-4 h-4 text-stone-400" />
                                    {result.data.municipio} - {result.data.uf}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <Phone className="w-4 h-4 text-stone-400" />
                                    {result.data.telefone_1 || 'N/A'}
                                  </div>
                                </div>

                                {result.data.cnaes_secundarios?.length > 0 && (
                                  <div className="md:col-span-2">
                                    <p className="text-stone-400 uppercase text-[10px] font-bold tracking-widest mb-1">Atividades Secundárias</p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {result.data.cnaes_secundarios.slice(0, 3).map((s, i) => (
                                        <span key={i} className="text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded border border-stone-200">
                                          {s.descricao}
                                        </span>
                                      ))}
                                      {result.data.cnaes_secundarios.length > 3 && (
                                        <span className="text-[11px] text-stone-400 italic">
                                          + {result.data.cnaes_secundarios.length - 3} outras
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {result.status === 'error' && (
                              <p className="text-red-500 text-sm mt-2 flex items-center gap-1">
                                <AlertCircle className="w-4 h-4" />
                                {result.error}
                              </p>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
