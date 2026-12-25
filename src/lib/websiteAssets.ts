import heroGymFloorImg from '../assets/images/hero_gym_floor_1795614767619.jpg';
import facilityInteriorImg from '../assets/images/facility_interior_1795614768565.jpg';
import facilityStrengthMachinesImg from '../assets/images/facility_strength_machines.jpg';
import facilityCardioZoneImg from '../assets/images/facility_cardio_zone.jpg';
import facilityFunctionalTurfImg from '../assets/images/facility_functional_turf.jpg';
import facilityWellnessSaunaImg from '../assets/images/facility_wellness_sauna.jpg';
import facilityPersonalTrainingImg from '../assets/images/facility_personal_training.jpg';
import trainingServicesImg from '../assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (1).jpeg';
import muscleBuildingFloorImg from '../assets/images/muscle_building_floor_1795623790016.jpg';
import programBoxingImg from '../assets/images/program_boxing_1795614768341.jpg';
import programConditioningImg from '../assets/images/program_conditioning_1795614768488.jpg';
import programStrengthImg from '../assets/images/program_strength_1795614767588.jpg';
import aboutPortraitImg from '../assets/images/regenerated_image_1796311908036.png';
import aboutSlide2Img from '../assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (2).jpeg';
import aboutSlide3Img from '../assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM (1).jpeg';
import aboutSlide4Img from '../assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM.jpeg';
import trainerPortraitImg from '../assets/images/trainer_portrait_1795614768836.jpg';
import yogaStudioImg from '../assets/images/yoga_mobility_studio_1795623788299.jpg';
import classAerobicsImg from '../assets/images/class_aerobics.jpg';
import coachPlaceholderImg from '../assets/images/download.png';

const LOCAL_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/hero_gym_floor_1795614767619.jpg': heroGymFloorImg,
  '/src/assets/images/facility_interior_1795614768565.jpg': facilityInteriorImg,
  '/src/assets/images/facility_strength_machines.jpg': facilityStrengthMachinesImg,
  '/src/assets/images/facility_cardio_zone.jpg': facilityCardioZoneImg,
  '/src/assets/images/facility_functional_turf.jpg': facilityFunctionalTurfImg,
  '/src/assets/images/facility_wellness_sauna.jpg': facilityWellnessSaunaImg,
  '/src/assets/images/facility_personal_training.jpg': facilityPersonalTrainingImg,
  '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (1).jpeg': trainingServicesImg,
  '/src/assets/images/muscle_building_floor_1795623790016.jpg': muscleBuildingFloorImg,
  '/src/assets/images/program_boxing_1795614768341.jpg': programBoxingImg,
  '/src/assets/images/program_conditioning_1795614768488.jpg': programConditioningImg,
  '/src/assets/images/program_strength_1795614767588.jpg': programStrengthImg,
  '/src/assets/images/regenerated_image_1796311908036.png': aboutPortraitImg,
  '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.15 AM (2).jpeg': aboutSlide2Img,
  '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM (1).jpeg': aboutSlide3Img,
  '/src/assets/images/WhatsApp Image 2026-12-25 at 8.17.16 AM.jpeg': aboutSlide4Img,
  '/src/assets/images/trainer_portrait_1795614768836.jpg': trainerPortraitImg,
  '/src/assets/images/yoga_mobility_studio_1795623788299.jpg': yogaStudioImg,
  '/src/assets/images/class_aerobics.jpg': classAerobicsImg,
  '/src/assets/images/download.png': coachPlaceholderImg,
};

export function resolveWebsiteAssetUrl(src?: string | null): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (!trimmed) return '';
  if (LOCAL_ASSET_MAP[trimmed]) return LOCAL_ASSET_MAP[trimmed];
  try {
    const decoded = decodeURI(trimmed);
    if (LOCAL_ASSET_MAP[decoded]) return LOCAL_ASSET_MAP[decoded];
  } catch {
    // Ignore malformed URI sequences
  }
  return trimmed;
}
