"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  createLocalProfile,
  resumeLocalProfile,
} from "@/lib/local-game-storage";

export function AuthPortal() {
  const router = useRouter();
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [handle, setHandle] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [pending, setPending] = useState(false);

  function continueLocalGame() {
    setErrorMessage("");
    try {
      resumeLocalProfile();
      router.replace("/collection");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo abrir la partida local.",
      );
    }
  }

  function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setPending(true);
    try {
      createLocalProfile(handle);
      router.replace("/collection");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo crear el perfil local.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="portal-screen">
      <div className="portal-stadium" aria-hidden="true">
        <span className="portal-stand portal-stand-one" />
        <span className="portal-stand portal-stand-two" />
        <span className="portal-pitch" />
        <span className="portal-ball">IE</span>
      </div>

      <section className="portal-panel" aria-labelledby="portal-welcome">
        <div className="portal-logo">
          <Image
            alt="Inazuma Eleven"
            height={235}
            priority
            src="/inazuma-eleven-logo.webp"
            width={574}
          />
        </div>

        {creatingProfile ? (
          <form className="portal-form" onSubmit={createProfile}>
            <p className="pixel-kicker">NUEVO JUGADOR</p>
            <h1 id="portal-welcome">CREAR PERFIL LOCAL</h1>
            <label className="pixel-field">
              <span>ALIAS DE JUGADOR</span>
              <input
                autoComplete="nickname"
                maxLength={24}
                minLength={2}
                onChange={(event) => setHandle(event.target.value)}
                placeholder="Tu nombre en el equipo"
                required
                value={handle}
              />
            </label>
            {errorMessage && (
              <p className="portal-message is-error" role="alert">
                {errorMessage}
              </p>
            )}
            <p className="portal-config-note">
              No hace falta contraseña. El perfil y la colección se guardan en
              este navegador.
            </p>
            <button
              className="pixel-button pixel-button-primary"
              disabled={pending}
              type="submit"
            >
              {pending ? "GUARDANDO..." : "EMPEZAR A COLECCIONAR"}
            </button>
            <button
              className="portal-back-button"
              onClick={() => {
                setCreatingProfile(false);
                setErrorMessage("");
              }}
              type="button"
            >
              ← VOLVER
            </button>
          </form>
        ) : (
          <div className="portal-welcome">
            <p className="pixel-kicker">EL CAMPO TE ESTÁ ESPERANDO</p>
            <h1 id="portal-welcome">¡BIENVENIDO!</h1>
            <p>
              Abre sobres, ficha jugadores y crea tu propio equipo de Inazuma.
            </p>
            <div className="portal-actions">
              <button
                className="pixel-button pixel-button-secondary"
                onClick={continueLocalGame}
                type="button"
              >
                <strong>YA TENGO PERFIL</strong>
                <small>Continuar mi partida</small>
              </button>
              <button
                className="pixel-button pixel-button-primary"
                onClick={() => {
                  setCreatingProfile(true);
                  setErrorMessage("");
                }}
                type="button"
              >
                <strong>CREAR PERFIL</strong>
                <small>Guardar mi colección</small>
              </button>
            </div>
            {errorMessage && (
              <p className="portal-message is-error" role="alert">
                {errorMessage}
              </p>
            )}
            <p className="portal-config-note">
              Guardado local en este dispositivo · sin cuenta en la nube
            </p>
          </div>
        )}

        <footer className="portal-footer">
          <span>INAZUMA ELEVEN · ULTIMATE COLLECTION</span>
          <span>PERFIL LOCAL</span>
          <a
            href="https://github.com/Zpidero/InazumaEleven_API"
            rel="noreferrer"
            target="_blank"
          >
            DATOS: INAZUMA ELEVEN VR API
          </a>
        </footer>
      </section>
    </main>
  );
}
