package com.varsql.web.dto.valid;
import jakarta.validation.Payload;
import jakarta.validation.Constraint;
import java.lang.annotation.Documented;
import java.lang.annotation.Retention;
import java.lang.annotation.Target;
import static java.lang.annotation.ElementType.ANNOTATION_TYPE;
import static java.lang.annotation.ElementType.TYPE;
import static java.lang.annotation.RetentionPolicy.RUNTIME;


/**
 * 
 * @author ytkim
 * {@code}
 * 
   @FieldMatch(first = "password", second = "confirmPassword", message = "The password fields must match")

   @FieldMatch.List({
	        @FieldMatch(first = "password", second = "confirmPassword", message = "The password fields must match"),
	        @FieldMatch(first = "email", second = "confirmEmail", message = "The email fields must match")
   })
 */

@Target({TYPE, ANNOTATION_TYPE})
@Retention(RUNTIME)
@Constraint(validatedBy = FieldMatchValidator.class)
@Documented
public @interface FieldMatch
{
    String message() default "The fields must match";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
    String first();
    String second();

    @Target({TYPE, ANNOTATION_TYPE})
    @Retention(RUNTIME)
    @Documented
    @interface List
    {
        FieldMatch[] value();
    }
}