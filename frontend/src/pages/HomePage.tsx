
import HeroSection from '../components/home/HeroSection';
import RideSearchForm from '../components/home/RideSearchForm';
import BenefitsSection from '../components/home/BenefitsSection';
import HowItWorksSection from '../components/home/HowItWorksSection';
import CTASection from '../components/home/CTASection';

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <RideSearchForm />
      <BenefitsSection />
      <HowItWorksSection />
      <CTASection />
    </>
  );
}
