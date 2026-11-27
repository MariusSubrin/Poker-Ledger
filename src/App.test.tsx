import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { AuthProvider } from './context/AuthContext';

describe('App - Shell responsive et navigation', () => {
  it('affiche le tableau de bord par défaut avec invite de connexion sans données fictives', () => {
    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );
    expect(screen.getByRole('heading', { name: /état de la table/i })).toBeInTheDocument();
    expect(screen.getByText(/bienvenue sur poker ledger/i)).toBeInTheDocument();
    expect(screen.queryByText('Thomas')).not.toBeInTheDocument();
  });

  it('navigue vers l’onglet Compter lors du clic sur le bouton de navigation', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );

    const countTab = screen.getByRole('button', { name: /compter/i });
    await user.click(countTab);

    expect(screen.getByText(/bienvenue sur poker ledger/i)).toBeInTheDocument();
  });

  it('navigue vers l’onglet Mains et affiche les 10 combinaisons officielles', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );

    const handsTab = screen.getByRole('button', { name: /mains/i });
    await user.click(handsTab);

    expect(screen.getByRole('heading', { name: /combinaisons de poker/i })).toBeInTheDocument();
    expect(screen.getByText('Quinte Flush Royale')).toBeInTheDocument();
    expect(screen.getByText('Carte Haute')).toBeInTheDocument();
  });

  it('navigue vers l’onglet Joueurs et affiche le titre Membres de la Table', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );

    const playersTab = screen.getByRole('button', { name: /joueurs/i });
    await user.click(playersTab);

    expect(screen.getByRole('heading', { name: /membres de la table/i })).toBeInTheDocument();
  });
});
