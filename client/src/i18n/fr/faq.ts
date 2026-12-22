import type { Dict } from "..";

export const faq: Dict["faq"] = {
  metaTitle: "FAQ — Tarifs, méthode, propriété et IA : nos réponses | CubicTech",
  metaDescription: "Réponses détaillées : prix et paiement, délais, propriété du code, NDA, clients internationaux, données et IA, hébergement et support chez CubicTech.",
  eyebrow: "FAQ",
  title: "Les questions qu'on nous pose avant chaque projet.",
  subtitle: "Des réponses directes sur le prix, la méthode, la propriété et les risques. Si votre question n'y figure pas, posez-la-nous — nous répondons sous un jour ouvré.",
  stillTitle: "Encore une question ?",
  stillText: "Envoyez-la-nous. Vous aurez une réponse directe de la personne qui développerait votre projet.",
  searchLabel: "Rechercher dans la FAQ",
  searchPlaceholder: "Par ex. « conditions de paiement » ou « propriété du code »",
  results: "Réponses correspondantes : {count}",
  noResults: "Aucune réponse ne correspond à votre recherche. Posez-nous la question directement — nous répondons sous un jour ouvré.",
  categories: [
    {
      id: "pricing",
      title: "Tarifs et paiement",
      items: [
        {
          q: "Combien coûte un projet ?",
          a: "Chaque service a un prix de départ publié sur notre page Tarifs, affiché en INR, USD, EUR ou AED. Il correspond à la version la plus simple. Votre prix final dépend du nombre de pages ou de fonctionnalités, des intégrations, des contenus et de la part de travail neuf par rapport à l'adaptation de l'existant. Après un appel gratuit, vous recevez une proposition écrite avec un prix fixe unique — pas une estimation qui gonfle.",
        },
        {
          q: "Pourquoi un prix fixe plutôt qu'un tarif horaire ?",
          a: "Avec une facturation à l'heure, c'est vous qui portez le risque de notre estimation. Avec un prix fixe, vous connaissez le total avant de vous engager, et c'est à nous de livrer dans ce cadre. La contrepartie : le périmètre est défini précisément dès le départ, et toute nouveauté est chiffrée séparément avant d'être réalisée.",
        },
        {
          q: "Quelles sont les conditions de paiement ?",
          a: "Les projets sont payés en trois jalons : 40 % au démarrage, 30 % au point intermédiaire convenu et 30 % à la livraison. Les factures sont payables sous 7 jours. Les forfaits mensuels, comme la maintenance et le marketing, sont facturés d'avance au début de chaque mois. Vous testez chaque jalon avant de payer le suivant.",
        },
        {
          q: "Pourquoi les prix internationaux diffèrent-ils des prix indiens ?",
          a: "Nous publions une grille tarifaire pour le marché indien en INR et une grille distincte pour les clients internationaux en USD, dont sont dérivés les prix en EUR et AED. Le périmètre, la qualité et la méthode sont identiques ; la différence reflète la façon dont chaque marché valorise le développement logiciel professionnel. Votre proposition est toujours établie dans une seule devise, convenue avant la signature.",
        },
        {
          q: "Qu'est-ce que le Diagnostic, et en ai-je besoin ?",
          a: "Le Diagnostic est un audit payant d'une semaine pour les projets dont la bonne solution n'est pas encore évidente — applications web complexes, automatisation par l'IA ou reprise d'un logiciel existant. Vous recevez un plan écrit avec des options chiffrées, les risques et un calendrier réaliste. Il vous appartient, et l'intégralité du montant est déduite si vous lancez un projet avec nous dans les 30 jours. Les sites web simples n'en ont généralement pas besoin.",
        },
        {
          q: "Qu'est-ce qui n'est pas inclus dans le prix ?",
          a: "Les coûts tiers sont refacturés au prix coûtant ou payés directement par vous : hébergement, noms de domaine, services d'e-mail, utilisation des modèles d'IA, plugins payants, médias de banque d'images et budgets publicitaires. Votre proposition liste tous les coûts tiers prévus, pour éviter toute surprise.",
        },
      ],
    },
    {
      id: "process",
      title: "Méthode et délais",
      items: [
        {
          q: "Combien de temps dure un projet ?",
          a: "Une landing page prend environ deux semaines ; un site d'entreprise, trois à six semaines ; des agents IA et de l'automatisation, trois à dix semaines ; une application web, six à seize semaines. Votre proposition fixe des jalons datés. Le principal facteur que nous ne maîtrisons pas est la rapidité avec laquelle les contenus, les accès et les validations nous parviennent — le planning précise donc ce dont nous avons besoin de votre part, et quand.",
        },
        {
          q: "Comment saurai-je où en est le projet ?",
          a: "Chaque client dispose d'un portail projet privé qui présente les jalons, les points d'avancement hebdomadaires écrits, les devis et les factures. Vous pouvez aussi consulter le travail en cours via un lien de préproduction et faire vos retours directement. Vous n'aurez jamais à nous relancer pour connaître l'état du projet.",
        },
        {
          q: "Qui travaillera réellement sur mon projet ?",
          a: "Le fondateur cadre, conçoit et développe votre projet, et reste votre interlocuteur du début à la fin. Si un projet requiert une compétence spécialisée que nous n'avons pas en interne, nous faisons appel à un prestataire sélectionné et le nommons dans votre proposition.",
        },
        {
          q: "De quoi avez-vous besoin de notre part pour démarrer ?",
          a: "Une proposition signée, le paiement du premier jalon et un court appel de lancement. Pendant le développement, nous aurons besoin des contenus (ou d'éléments pour les rédiger nous-mêmes), d'accès aux systèmes existants, et d'une personne capable de valider les décisions en quelques jours ouvrés.",
        },
        {
          q: "Et si nous voulons changer quelque chose en cours de projet ?",
          a: "Les petits ajustements dans le périmètre convenu font partie du travail. Toute nouveauté est chiffrée par écrit avec son impact sur le calendrier, et vous décidez de l'ajouter maintenant, plus tard ou pas du tout. Rien n'est facturé sans votre accord écrit.",
        },
        {
          q: "Combien de projets menez-vous en parallèle ?",
          a: "Peu, et c'est voulu — pour que chaque projet reçoive une réelle attention. Si nous ne pouvons pas démarrer dans un délai raisonnable, nous vous indiquons honnêtement la date de démarrage la plus proche plutôt que de surcharger notre planning.",
        },
      ],
    },
    {
      id: "ownership",
      title: "Propriété, contrats et sécurité",
      items: [
        {
          q: "À qui appartiennent le code et les maquettes ?",
          a: "À vous. À réception du paiement intégral, vous êtes propriétaire de tous les livrables et du code source produits pour votre projet. Nous conservons la propriété de nos outils et bibliothèques préexistants et vous accordons une licence pour les utiliser dans le cadre de votre projet. Tout vous est remis avec la documentation et l'ensemble des accès.",
        },
        {
          q: "Signez-vous un accord de confidentialité (NDA) ?",
          a: "Oui. Envoyez-nous votre NDA et nous le signerons avant que vous ne partagiez les détails. Notre contrat standard comprend également une clause de confidentialité : chaque partie garde confidentielles les informations non publiques de l'autre pendant le projet et deux ans après.",
        },
        {
          q: "Que se passe-t-il après le lancement si quelque chose ne fonctionne plus ?",
          a: "Nous corrigeons gratuitement les défauts du travail livré pendant 30 jours après la livraison. Ensuite, vous pouvez opter pour un contrat de maintenance mensuel (monitoring, mises à jour et améliorations), ou demander des corrections sous forme de petites prestations séparées.",
        },
        {
          q: "Pouvons-nous mettre fin au contrat de manière anticipée ?",
          a: "Oui. Chaque partie peut résilier le contrat moyennant un préavis écrit de 14 jours. Vous payez le travail réalisé jusqu'à cette date, et nous vous remettons tout ce qui a été produit, dans un état exploitable.",
        },
        {
          q: "Où notre application est-elle hébergée, et qui la contrôle ?",
          a: "Sur des comptes cloud à votre nom — ou créés par nous puis transférés à vous. Vous détenez les clés de votre hébergement, de votre domaine et de vos données : vous ne dépendez jamais de nous.",
        },
        {
          q: "Comment gérez-vous la sécurité et les données personnelles ?",
          a: "Nous appliquons les bonnes pratiques standard de développement sécurisé : connexions chiffrées, identifiants hachés, contrôle d'accès par rôles, mises à jour des dépendances et sauvegardes. Nous ne collectons que les données nécessaires à votre projet et pouvons respecter vos exigences en matière de protection des données, notamment le DPDP Act indien et le RGPD (GDPR) pour les utilisateurs européens.",
        },
      ],
    },
    {
      id: "international",
      title: "Clients internationaux",
      items: [
        {
          q: "Travaillez-vous avec des clients hors d'Inde ?",
          a: "Oui. Nous travaillons à distance et accompagnons des projets en Inde, aux États-Unis, en Europe et au Moyen-Orient. Tout — appels, documents, points d'avancement et portail projet — est pensé pour fonctionner d'un fuseau horaire à l'autre.",
        },
        {
          q: "Comment gérez-vous les fuseaux horaires ?",
          a: "Nous travaillons à l'heure de l'Inde (IST, UTC+5:30), du lundi au samedi. Cela offre un recouvrement sur toute la journée de travail avec le Golfe, les matinées avec l'Europe et le Royaume-Uni, et des appels tôt le matin ou en soirée avec les États-Unis. Grâce aux points hebdomadaires écrits, rien ne dépend du fait d'être en ligne au même moment.",
        },
        {
          q: "Dans quelles devises pouvons-nous payer ?",
          a: "Nous facturons en INR pour les clients indiens et en USD, EUR ou AED pour les clients internationaux. La devise est fixée dans votre proposition avant la signature.",
        },
        {
          q: "Pouvez-vous créer des sites multilingues ou de droite à gauche ?",
          a: "Oui — y compris des mises en page en arabe de droite à gauche, en hindi, en allemand et en français. Ce site en est un exemple : changez de langue depuis le menu.",
        },
      ],
    },
    {
      id: "ai",
      title: "IA et automatisation",
      items: [
        {
          q: "L'IA va-t-elle remplacer mes collaborateurs ?",
          a: "C'est rarement le bon objectif. Une bonne automatisation supprime la partie répétitive d'un poste — répondre à la même question, ressaisir des données, rédiger des e-mails de routine — pour que vos équipes consacrent leur temps au travail qui demande du discernement. Nous concevons chaque agent avec un passage de relais clair vers un humain.",
        },
        {
          q: "Nos données servent-elles à entraîner des modèles d'IA ?",
          a: "Nous utilisons des fournisseurs d'IA dont les conditions professionnelles excluent l'entraînement sur vos données, n'envoyons que ce dont chaque tâche a besoin, et documentons précisément où vont vos données. Les étapes sensibles restent soumises à une validation humaine.",
        },
        {
          q: "Comment évitez-vous que l'IA ne commette des erreurs ?",
          a: "Nous limitons les agents aux tâches qu'ils peuvent accomplir de façon fiable, les testons sur des exemples réels avant le lancement, restreignons ce qu'ils ont le droit de faire, et exigeons une validation humaine pour toute action ayant des conséquences — envoyer, payer, s'engager. Chaque action est journalisée.",
        },
        {
          q: "Combien coûte le fonctionnement d'un agent IA chaque mois ?",
          a: "L'utilisation des modèles coûte généralement une petite fraction de la valeur du temps qu'elle fait gagner. Nous estimons les coûts de fonctionnement lors du cadrage, les indiquons dans votre proposition, et mettons en place des alertes pour que l'usage ne vous surprenne jamais.",
        },
      ],
    },
  ],
};
