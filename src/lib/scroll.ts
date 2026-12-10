const NAVBAR_CLEARANCE_PX = 96; // 80px fixed navbar + 16px clean top breathing room

/**
 * Scrolls smoothly to the start of a section's main content header
 * (skipping outer section vertical padding so no extra blank space sits at the top).
 */
export function scrollToSectionById(sectionId: string): void {
  if (!sectionId || sectionId === 'hero') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const section = document.getElementById(sectionId);
  if (!section) return;

  const contentRoot =
    Array.from(section.children).find((child): child is HTMLElement =>
      child instanceof HTMLElement && child.classList.contains('max-w-[1440px]')
    ) ?? section;

  const targetY = Math.max(
    0,
    contentRoot.getBoundingClientRect().top + window.scrollY - NAVBAR_CLEARANCE_PX
  );

  window.scrollTo({ top: targetY, behavior: 'smooth' });
}
