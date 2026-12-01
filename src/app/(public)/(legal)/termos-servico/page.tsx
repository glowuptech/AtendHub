import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Termos de Serviço" };

export default function TermsPage() {
  return (
    <>
      <h1>Termos de Serviço</h1>
      <p>O AtendHub é operado pela GlowUp e reúne ferramentas de atendimento, formulários, agendamentos, gestão de clientes, planejamento e análise de campanhas. Estes termos se aplicam ao uso do serviço. Condições comerciais específicas, quando contratadas, constam no instrumento firmado com o cliente.</p>

      <h2>Acesso e uso autorizado</h2>
      <p>Use a plataforma dentro das permissões concedidas à sua conta. Mantenha suas credenciais protegidas e comunique suspeitas de acesso indevido. Ao vincular contas de anúncios, canais de contato ou outros ativos, confirme que você tem autorização para administrá-los e compartilhar os dados necessários à integração.</p>

      <h2>Responsabilidades pelo conteúdo e pelo atendimento</h2>
      <p>Quem publica formulários, mensagens, criativos ou campanhas deve ter autorização para usar os materiais e dados inseridos, prestar os avisos aplicáveis e observar as regras profissionais, legais e das plataformas integradas. O cliente é responsável pela conferência dos dados e pelas decisões de atendimento, agendamento e investimento tomadas com apoio do AtendHub.</p>

      <h2>Integrações e disponibilidade</h2>
      <p>Recursos conectados à Meta e a outros serviços dependem das permissões, da disponibilidade e das regras desses provedores. Métricas podem apresentar atrasos ou diferenças de atribuição. Investimentos, cobranças e pagamentos de anúncios seguem as condições da plataforma de anúncios e da respectiva conta.</p>

      <h2>Uso indevido, suspensão e encerramento</h2>
      <p>É proibido usar o serviço para fraude, spam, acesso indevido a dados ou interferência na operação da plataforma. O acesso pode ser restringido em caso de risco de segurança, obrigação legal ou violação destes termos, conforme a legislação e o contrato aplicável. Solicitações sobre encerramento de conta ou tratamento de dados podem ser encaminhadas pelos canais indicados abaixo.</p>

      <h2>Privacidade e contato</h2>
      <p>Consulte a <Link href="/politica-privacidade">Política de Privacidade</Link> para entender como os dados são tratados e como exercer seus direitos. Para dúvidas sobre estes termos, escreva para <a href="mailto:glowup.assessoria@gmail.com">glowup.assessoria@gmail.com</a>.</p>
    </>
  );
}
